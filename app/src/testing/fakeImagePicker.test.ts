import { cacheFileBytes, cacheFiles, resetFileSystem } from './fakeFileSystem';
import { fakeImagePickerModule, pickerAnswers, resetImagePicker } from './fakeImagePicker';

const { launchImageLibraryAsync } = fakeImagePickerModule;

describe('the fake photo picker', () => {
  test('copies the chosen photo to its own folder, and keeps the options', async () => {
    resetFileSystem();
    const picker = resetImagePicker();
    picker.answer(pickerAnswers.photo('marker.heic', new Uint8Array([7, 8])));

    const result = await launchImageLibraryAsync({ mediaTypes: 'images' });

    expect(result).toMatchObject({
      canceled: false,
      assets: [{ uri: 'file:///cache/ImagePicker/photo-1.heic', fileName: 'marker.heic' }],
    });
    expect(cacheFiles()).toEqual(['ImagePicker/photo-1.heic']);
    expect(cacheFileBytes('ImagePicker/photo-1.heic')).toEqual(new Uint8Array([7, 8]));
    expect(picker.openings).toEqual([{ mediaTypes: 'images' }]);
  });

  test('is cancelled without a script, and can fail', async () => {
    const picker = resetImagePicker();
    expect(await launchImageLibraryAsync()).toEqual({ canceled: true, assets: null });

    picker.answer(pickerAnswers.unreadable());
    await expect(launchImageLibraryAsync()).rejects.toThrow('FailedToReadImage');
  });
});
