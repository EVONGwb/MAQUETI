let connection;

export async function draft(key, value) {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("maqueti-listings", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const db = await connection;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", value === undefined ? "readonly" : "readwrite");
    const store = tx.objectStore("drafts");
    const request = value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

function encode(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob
    ? resolve(new File([blob], "foto.jpg", {type: blob.type}))
    : reject(new Error("No se pudo preparar la foto.")), "image/jpeg", 0.84));
}

export async function compressPhoto(file) {
  if (file.size > 25 * 1024 ** 2) throw new Error("Cada foto debe pesar menos de 25 MB.");
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const photo = await encode(canvas);
    if (photo.size > 5 * 1024 ** 2) throw new Error();
    return photo;
  } catch {
    throw new Error("No se pudo leer la foto. Prueba con JPG, PNG o WebP.");
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

// Only the local preview uses the existing real-estate triptych.
export async function demoListing() {
  const img = new Image();
  img.src = "/inmuebles.jpg";
  await img.decode();
  const files = await Promise.all([1, 2].map(index => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, -index * canvas.width, 0);
    return encode(canvas);
  }));
  return { files, title: "Casa con jardín y terraza", category: "Inmuebles",
    subcategory: "Viviendas en alquiler", price: "250000", city: "Malabo",
    description: "Tres habitaciones, salón luminoso y jardín privado." };
}
