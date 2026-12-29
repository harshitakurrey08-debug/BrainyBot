import { toast } from "sonner";

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Clipboard unavailable. Select the result and copy manually.");
  }
}

export function downloadText(title, extension, content) {
  try {
    const type = { md: "text/markdown", txt: "text/plain", csv: "text/csv" }[extension];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type: type + ";charset=utf-8" }));
    link.download = title.toLowerCase().replaceAll(" ", "-") + "." + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    toast.success("Download started");
  } catch {
    toast.error("Download unavailable. Try copying the result.");
  }
}
