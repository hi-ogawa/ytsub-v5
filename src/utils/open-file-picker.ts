export function openFilePicker(options: { onFile: (file: File) => void }) {
  const input = document.createElement("input");
  input.type = "file";
  input.addEventListener(
    "change",
    () => {
      const file = input.files?.[0];
      if (file) {
        options.onFile(file);
      }
    },
    { once: true },
  );
  input.click();
}
