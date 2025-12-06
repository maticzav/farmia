/**
 * Convolves an image with a kernel.
 */
export function conv(img: number[], kernel: number[]): number[] {
  const result = []
  for (let i = 0; i < img.length - kernel.length + 1; i++) {
    result.push(img.slice(i, i + kernel.length).reduce((acc, val, idx) => acc + val * kernel[idx], 0))
  }
  return result
}

/**
 * Returns the index of the maximum value in an image.
 */
export function argmax(img: number[]): [idx: number, val: number] {
  let max = img[0]
  let maxIndex = 0
  for (let i = 1; i < img.length; i++) {
    if (img[i] > max) {
      max = img[i]
      maxIndex = i
    }
  }
  return [maxIndex, max]
}
