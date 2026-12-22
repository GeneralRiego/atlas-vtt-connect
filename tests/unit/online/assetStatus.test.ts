import { describe, expect, it } from 'vitest';
import { clearImagesText, keepImagesText, progressText } from '../../../src/app/online/preview/assetStatus';

const MB = 1024 * 1024;

describe('asset status texts', () => {
  it('shows the loading bar only while images are outstanding, in MB with one decimal', () => {
    expect(progressText({ outstanding: 0, receivedBytes: 0, totalBytes: 0 })).toBeNull();
    expect(progressText({ outstanding: 2, receivedBytes: 0, totalBytes: 0 })).toBe('Cargando imágenes…');
    expect(progressText({ outstanding: 2, receivedBytes: 3.2 * MB, totalBytes: 5.1 * MB })).toBe('Cargando imágenes… 3.2 de 5.1 MB');
    expect(progressText({ outstanding: 1, receivedBytes: 1000, totalBytes: 150_000 })).toBe('Cargando imágenes… 0.0 de 0.1 MB');
  });

  it('names the switch and the clear button', () => {
    expect(keepImagesText({ keep: true, available: true, usedBytes: 0 })).toBe('Guardar las imágenes en este equipo');
    expect(keepImagesText({ keep: false, available: true, usedBytes: 0 })).toBe('Guardar las imágenes en este equipo');
    expect(keepImagesText({ keep: true, available: false, usedBytes: 0 })).toBe("No se puede guardar en este equipo");
    expect(clearImagesText(0)).toBe('Borrar las imágenes guardadas');
    expect(clearImagesText(12.34 * MB)).toBe('Borrar las imágenes guardadas (12.3 MB)');
  });
});
