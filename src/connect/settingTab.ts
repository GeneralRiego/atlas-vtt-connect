import {
  Notice, PluginSettingTab, Setting, type App, type Plugin, type SettingDefinitionItem, type TextComponent, type ToggleComponent,
} from 'obsidian';
import { DEFAULT_ONLINE_SETTINGS, formatTurnServers, parseTurnServers, type OnlineSettings } from '../app/online/onlineSettings';
import { NEW_TABLE_KEY_LABEL, newTableKey } from './newTableKey';
import type { ConnectSettingsStore } from './settingsStore';

function isHttpUrl(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Rows with several controls keep their text readable: the controls wrap below it (`settings-rows.scss`). */
const WRAP_CLASS = 'atlas-setting-wrap';
/** Controls too wide to sit beside the text take their own full-width row under it. */
const BELOW_CLASS = 'atlas-setting-wrap--below';

type Signaling = OnlineSettings['signaling'];

/** One settings row. `render` adds the controls (name and description are already set) and may return its cleanup. */
interface SettingRow {
  name: string;
  desc: string;
  /** Extra terms for Obsidian's settings search. */
  aliases?: string[];
  render: (setting: Setting) => void | (() => void);
}

/** Connect's settings: how online play finds players, and what notes and maps share. */
export class ConnectSettingTab extends PluginSettingTab {
  private cleanups: Array<() => void> = [];

  /**
   * `sharingNotice`: why notes and maps cannot be shared with the bound Atlas, or null when they can (or no Atlas is
   * bound). `replaceTableKey`: what the New table key button runs (`newTableKey`, which asks first).
   */
  constructor(
    app: App, plugin: Plugin, private readonly settings: ConnectSettingsStore, private readonly sharingNotice: () => string | null = () => null,
    private readonly replaceTableKey: () => void = () => { void newTableKey({ settings }); },
  ) {
    super(app, plugin);
  }

  /** Obsidian 1.13 and later draw (and search) the tab from these. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.rows().map((row) => ({
      name: row.name, desc: row.desc, ...(row.aliases ? { aliases: row.aliases } : {}), render: row.render,
    }));
  }

  /** The same rows, drawn by hand where Obsidian does not read the definitions (before 1.13). */
  display(): void {
    this.hide();
    this.containerEl.empty();
    for (const row of this.rows()) {
      const cleanup = row.render(new Setting(this.containerEl).setName(row.name).setDesc(row.desc));
      if (cleanup) this.cleanups.push(cleanup);
    }
  }

  hide(): void {
    for (const cleanup of this.cleanups.splice(0)) cleanup();
  }

  private rows(): SettingRow[] {
    const notice = this.sharingNotice();
    return [
      this.signalingRow(), this.addressRow(), this.keyRow(), this.relayRow(), this.pageRow(), this.tableKeyRow(),
      ...(notice ? [this.sharingRow(notice)] : []), this.propertiesRow(), this.imagesRow(), this.logRow(),
    ];
  }

  private signaling(): Signaling {
    return this.settings.get().signaling;
  }

  private setSignaling(partial: Partial<Signaling>): void {
    this.settings.set({ signaling: { ...this.signaling(), ...partial } });
  }

  /** The own server's fields stay in place, shown disabled, while the PeerJS cloud is chosen. */
  private ownServerFields(setting: Setting, fields: Array<TextComponent | ToggleComponent>): () => void {
    const sync = (): void => {
      const off = this.signaling().mode !== 'custom';
      setting.settingEl.toggleClass('is-disabled', off);
      for (const field of fields) field.setDisabled(off);
    };
    sync();
    return this.settings.onChange(sync);
  }

  private signalingRow(): SettingRow {
    return {
      name: 'Servidor de conexión',
      desc: 'Ayuda a los jugadores a encontrar tu sesión. No pasan por él datos de la partida. El servicio gratuito de PeerJS funciona sin tocar nada. Solo se usa mientras hay una sesión.',
      aliases: ['peerjs', 'online', 'multiplayer', 'remote'],
      render: (setting) => {
        setting.addDropdown((dropdown) => dropdown
          .addOption('cloud', 'PeerJS cloud (free)')
          .addOption('custom', 'Mi propio servidor')
          .setValue(this.signaling().mode)
          .onChange((value) => this.setSignaling({ mode: value === 'custom' ? 'custom' : 'cloud' })));
      },
    };
  }

  private addressRow(): SettingRow {
    return {
      name: 'Dirección de tu servidor',
      desc: 'Servidor, puerto y ruta de tu peerjs-server. Se usa al elegir "Mi propio servidor".',
      render: (setting) => {
        const fields: TextComponent[] = [];
        const field = (label: string, build: (text: TextComponent) => TextComponent): void => {
          setting.addText((text) => {
            fields.push(build(text));
            text.inputEl.setAttribute('aria-label', label);
            if (label === 'Servidor') text.inputEl.addClass('atlas-setting-wrap__wide');
          });
        };
        setting.setClass(WRAP_CLASS).setClass(BELOW_CLASS);
        field('Servidor', (text) => text.setPlaceholder('peer.example.org').setValue(this.signaling().host)
          .onChange((value) => this.setSignaling({ host: value.trim() })));
        field('Puerto', (text) => text.setPlaceholder('443').setValue(String(this.signaling().port))
          .onChange((value) => {
            const number = Number(value);
            if (Number.isInteger(number) && number >= 1 && number <= 65535) this.setSignaling({ port: number });
          }));
        field('Ruta', (text) => text.setPlaceholder('/').setValue(this.signaling().path)
          .onChange((value) => this.setSignaling({ path: value.trim() || '/' })));
        return this.ownServerFields(setting, fields);
      },
    };
  }

  private keyRow(): SettingRow {
    return {
      name: 'Clave y TLS de tu servidor',
      desc: 'La clave que espera tu peerjs-server y si usa TLS (https).',
      render: (setting) => {
        const fields: Array<TextComponent | ToggleComponent> = [];
        setting
          .setClass(WRAP_CLASS)
          .addText((text) => {
            fields.push(text
              .setPlaceholder(DEFAULT_ONLINE_SETTINGS.signaling.key)
              .setValue(this.signaling().key)
              .onChange((key) => this.setSignaling({ key: key.trim() || 'peerjs' })));
            text.inputEl.setAttribute('aria-label', 'Clave');
          })
          .addToggle((toggle) => {
            fields.push(toggle.setValue(this.signaling().secure).onChange((secure) => this.setSignaling({ secure })));
            toggle.toggleEl.setAttribute('aria-label', 'Usar TLS');
          });
        return this.ownServerFields(setting, fields);
      },
    };
  }

  private relayRow(): SettingRow {
    return {
      name: 'Servidores de retransmisión (TURN)',
      desc: 'Para jugadores cuya red bloquea las conexiones directas. Uno por línea: turn:servidor:puerto usuario contraseña. Los jugadores los reciben en el enlace.',
      aliases: ['turn', 'relay', 'nat', 'firewall'],
      render: (setting) => {
        setting.setClass(WRAP_CLASS).setClass(BELOW_CLASS).addTextArea((area) => area
          .setPlaceholder(formatTurnServers([{ urls: 'turn:relay.example.org:3478', username: 'user', credential: 'password' }]))
          .setValue(formatTurnServers(this.settings.get().turnServers))
          .onChange((text) => this.settings.set({ turnServers: parseTurnServers(text) })));
      },
    };
  }

  private pageRow(): SettingRow {
    return {
      name: 'Página de jugadores',
      desc: 'La página web que abren los jugadores para entrar. Cámbiala si la publicas tú.',
      render: (setting) => {
        setting.setClass(WRAP_CLASS).setClass(BELOW_CLASS).addText((text) => {
          text
            .setValue(this.settings.get().playerPageUrl)
            .onChange((url) => { if (isHttpUrl(url.trim())) this.settings.set({ playerPageUrl: url.trim() }); });
          // Once, when the field is left with a changed value, not on every keystroke.
          text.inputEl.addEventListener('change', () => {
            const url = text.inputEl.value.trim();
            if (url && !isHttpUrl(url)) new Notice("Eso no es una dirección web. La página de jugadores no ha cambiado.");
          });
        });
      },
    };
  }

  private tableKeyRow(): SettingRow {
    return {
      name: 'Clave de mesa',
      desc: 'Demuestra a los jugadores que la sesión es de tu mesa. No sale de este equipo. Crea una nueva si alguien puede tener una copia; tendrás que dar paso otra vez a cada jugador.',
      aliases: ['key', 'table', 'security', 'privacy'],
      render: (setting) => {
        setting.addButton((button) => button
          .setButtonText(NEW_TABLE_KEY_LABEL)
          .onClick(() => this.replaceTableKey()));
      },
    };
  }

  /** Shown while the bound Atlas cannot share: an older Atlas without `scenes` and `bundles`. */
  private sharingRow(notice: string): SettingRow {
    return { name: 'Compartir notas y mapas', desc: notice, aliases: ['sharing', 'share', 'update'], render: () => undefined };
  }

  private propertiesRow(): SettingRow {
    return {
      name: 'Propiedades de las notas compartidas',
      desc: 'Propiedades que conservan las notas que compartes, separadas por comas. Las demás se quitan antes de enviar; atlas-share, siempre.',
      aliases: ['sharing', 'frontmatter', 'atlas-share'],
      render: (setting) => {
        setting.setClass(WRAP_CLASS).setClass(BELOW_CLASS).addText((text) => text
          .setPlaceholder('Tags, aliases')
          .setValue(this.settings.get().shareableProperties.join(', '))
          .onChange((value) => this.settings.set({
            shareableProperties: value.split(',').map((key) => key.trim()).filter((key) => key && key !== 'atlas-share'),
          })));
      },
    };
  }

  private imagesRow(): SettingRow {
    return {
      name: 'Guardar las imágenes en este equipo',
      desc: 'Al entrar en una sesión desde Atlas, guarda sus imágenes fuera de tu bóveda para que la próxima cargue antes. Al desactivarlo se borran.',
      aliases: ['cache', 'images', 'join', 'online'],
      render: (setting) => {
        setting.addToggle((toggle) => toggle
          .setValue(this.settings.get().keepImages)
          .onChange((keepImages) => this.settings.set({ keepImages })));
      },
    };
  }

  private logRow(): SettingRow {
    return {
      name: 'Registrar los eventos del juego en línea',
      desc: 'For troubleshooting: writes what Atlas sends to online players, and every change of the presented scene, to the developer console.',
      aliases: ['debug', 'diagnostics', 'console', 'online'],
      render: (setting) => {
        setting.addToggle((toggle) => toggle
          .setValue(this.settings.get().logEvents)
          .onChange((logEvents) => this.settings.set({ logEvents })));
      },
    };
  }
}
