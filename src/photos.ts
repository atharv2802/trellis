/* A photo small enough to keep with its pin. Drawing it again also leaves out everything a camera
   hides in a photo, such as where it was taken. */
export async function shrink(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: w, naturalHeight: h } = image
    for (const [side, quality] of [
      [900, 0.8],
      [900, 0.6],
      [640, 0.6],
    ]) {
      const scale = Math.min(1, side / Math.max(w, h))
      const [width, height] = [w, h].map((n) => Math.max(1, Math.round(n * scale)))
      const canvas = Object.assign(document.createElement('canvas'), { width, height })
      const paint = canvas.getContext('2d')!
      paint.fillStyle = '#fff' // a picture may have see-through parts, and a JPEG cannot
      paint.fillRect(0, 0, width, height)
      paint.drawImage(image, 0, 0, width, height)
      const picture = canvas.toDataURL('image/jpeg', quality)
      if (picture.length <= 400000) return picture
    }
  } catch {
    // Said below.
  } finally {
    URL.revokeObjectURL(url)
  }
  throw Error('This photo could not be used. Try another one.')
}
