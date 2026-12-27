/**
 * Compress an image File in the browser using Canvas before uploading.
 * Reduces typical 3-8 MB mobile screenshots down to ~80-150 KB while keeping
 * transaction text and 12-digit UTR numbers legible.
 */
export const compressReceiptImage = (file, { maxWidth = 1080, maxHeight = 1920, quality = 0.78 } = {}) => {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) {
            reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'))
            return
        }

        const reader = new FileReader()
        reader.onerror = () => reject(new Error('Failed to read selected image file.'))

        reader.onload = (event) => {
            const img = new Image()
            img.onerror = () => reject(new Error('Invalid or corrupted image file.'))

            img.onload = () => {
                let { width, height } = img

                if (width > maxWidth || height > maxHeight) {
                    const ratio = Math.min(maxWidth / width, maxHeight / height)
                    width = Math.round(width * ratio)
                    height = Math.round(height * ratio)
                }

                const canvas = document.createElement('canvas')
                canvas.width = width
                canvas.height = height

                const ctx = canvas.getContext('2d')
                ctx.drawImage(img, 0, 0, width, height)

                // Prefer WebP for smaller payloads; fall back to JPEG if unsupported
                let dataUrl = canvas.toDataURL('image/webp', quality)
                if (!dataUrl.startsWith('data:image/webp')) {
                    dataUrl = canvas.toDataURL('image/jpeg', quality)
                }

                const base64Length = dataUrl.split(',')[1]?.length || 0
                const approxBytes = Math.round((base64Length * 3) / 4)
                const sizeKB = Math.max(1, Math.round(approxBytes / 1024))

                resolve({
                    dataUrl,
                    sizeKB,
                    width,
                    height,
                })
            }

            img.src = event.target.result
        }

        reader.readAsDataURL(file)
    })
}
