// saveBlob.js
// Descarga un Blob con nombre. La URL se libera más tarde: Safari y Firefox
// empiezan la descarga después del clic y, si se revoca al momento, los
// archivos grandes (ZIP de un libro) llegan vacíos o no llegan.
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
