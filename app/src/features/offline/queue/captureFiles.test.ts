// The images of the queue (app-capture design D7), on the file system's fake.
import {
  cacheFiles,
  cacheFileBytes,
  failCopies,
  putCacheFile,
  resetFileSystem,
} from '@/testing/fakeFileSystem';

import { captureFiles, clearLeftoverPhotos, clearPickedImages, imageSize } from './captureFiles';

jest.mock(
  'expo-file-system',
  () =>
    jest.requireActual<typeof import('@/testing/fakeFileSystem')>('@/testing/fakeFileSystem')
      .fakeFileSystemModule,
);

const NAME = '01M7A5K2800000000000000000.heic';
const BYTES = new Uint8Array([1, 2, 3, 4, 5]);

beforeEach(() => {
  resetFileSystem();
});

describe('captureFiles', () => {
  test('keeps the bytes of the photo under the name of its capture, and answers their size', async () => {
    const picked = putCacheFile('ImagePicker/photo.heic', BYTES);

    expect(await captureFiles.keep(picked, NAME)).toBe(5);

    expect(cacheFileBytes(`captures/${NAME}`)).toEqual(BYTES);
    expect(captureFiles.exists(NAME)).toBe(true);
    expect(captureFiles.uriOf(NAME)).toBe(`file:///cache/captures/${NAME}`);
    // The sheet still holds the photo, until the capture is in the queue.
    expect(cacheFiles()).toEqual(['ImagePicker/photo.heic', `captures/${NAME}`]);
    captureFiles.discardPicked(picked);
    expect(cacheFiles()).toEqual([`captures/${NAME}`]);
  });

  test('a photo that cannot be copied rejects, and is still there', async () => {
    const picked = putCacheFile('ImagePicker/photo.heic', BYTES);
    failCopies(true);

    await expect(captureFiles.keep(picked, NAME)).rejects.toThrow();

    expect(cacheFiles()).toEqual(['ImagePicker/photo.heic']);
    expect(captureFiles.exists(NAME)).toBe(false);
  });

  test('deletes an image once, then nothing', async () => {
    putCacheFile(`captures/${NAME}`, BYTES);

    captureFiles.delete(NAME);
    captureFiles.delete(NAME);

    expect(cacheFiles()).toEqual([]);
  });

  test('the sweep leaves the images of the queue, and touches no other folder', () => {
    for (const path of [
      `captures/${NAME}`,
      'captures/01M7A5K2800000000000000001.png',
      'ImagePicker/photo.png',
      'uploads/8D2C1E8A',
      'export/hippo-export.zip',
    ]) {
      putCacheFile(path, BYTES);
    }

    captureFiles.sweep(new Set([NAME]));

    expect(cacheFiles()).toEqual([
      'ImagePicker/photo.png',
      `captures/${NAME}`,
      'export/hippo-export.zip',
      'uploads/8D2C1E8A',
    ]);
  });

  test('the photos a killed app left being chosen or sent are deleted, the queue kept', () => {
    for (const path of [`captures/${NAME}`, 'ImagePicker/photo.png', 'uploads/8D2C1E8A']) {
      putCacheFile(path, BYTES);
    }

    clearLeftoverPhotos();
    clearLeftoverPhotos();

    expect(cacheFiles()).toEqual([`captures/${NAME}`]);
  });

  test('the sweep of a phone without any folder does nothing', () => {
    captureFiles.sweep(new Set());

    expect(cacheFiles()).toEqual([]);
  });
});

describe('The photo the picker gave', () => {
  test('is measured on the file itself', () => {
    expect(imageSize(putCacheFile('ImagePicker/photo.heic', BYTES))).toBe(5);
    expect(imageSize('file:///cache/ImagePicker/missing.heic')).toBeNull();
  });

  test('is deleted with the folder of the picker, the images of the queue kept', () => {
    putCacheFile('ImagePicker/photo.heic', BYTES);
    putCacheFile('ImagePicker/other.png', BYTES);
    putCacheFile(`captures/${NAME}`, BYTES);

    clearPickedImages();
    clearPickedImages();

    expect(cacheFiles()).toEqual([`captures/${NAME}`]);
  });
});
