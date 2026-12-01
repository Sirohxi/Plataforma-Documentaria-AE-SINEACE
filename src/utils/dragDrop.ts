export interface DroppedFileEntry {
  file: File;
  /** Relative subfolder segments before the filename, e.g. ['Subcarpeta', 'Nivel2'] */
  folderSegments: string[];
}

function readAllDirectoryEntries(
  reader: FileSystemDirectoryReader
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const entries: FileSystemEntry[] = [];
    const readNext = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) {
            resolve(entries);
          } else {
            entries.push(...batch);
            readNext();
          }
        },
        (err) => reject(err)
      );
    };
    readNext();
  });
}

function fileFromEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });
}

async function traverseEntry(
  entry: FileSystemEntry,
  parentSegments: string[],
  acc: DroppedFileEntry[]
): Promise<void> {
  if (entry.isFile) {
    const file = await fileFromEntry(entry as FileSystemFileEntry);
    acc.push({ file, folderSegments: parentSegments });
  } else if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const children = await readAllDirectoryEntries(reader);
    const nextSegments = [...parentSegments, entry.name];
    for (const child of children) {
      await traverseEntry(child, nextSegments, acc);
    }
  }
}

/**
 * Extracts all dropped files and nested directories recursively from a DragEvent DataTransfer.
 */
export async function extractDroppedEntries(
  dataTransfer: DataTransfer
): Promise<DroppedFileEntry[]> {
  const result: DroppedFileEntry[] = [];
  const items = dataTransfer.items;

  if (items && items.length > 0) {
    const entries: FileSystemEntry[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && typeof item.webkitGetAsEntry === 'function') {
        const entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      }
    }

    if (entries.length > 0) {
      for (const entry of entries) {
        await traverseEntry(entry, [], result);
      }
      return result;
    }
  }

  // Fallback for browsers without webkitGetAsEntry
  for (let i = 0; i < dataTransfer.files.length; i += 1) {
    const file = dataTransfer.files[i];
    if (file) {
      result.push({ file, folderSegments: [] });
    }
  }
  return result;
}

/**
 * Extracts files and folder hierarchy from an <input webkitdirectory> FileList.
 */
export function extractDirectoryInputEntries(fileList: FileList): DroppedFileEntry[] {
  const result: DroppedFileEntry[] = [];
  for (let i = 0; i < fileList.length; i += 1) {
    const file = fileList[i];
    if (!file) continue;
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const parts = rel ? rel.split('/').filter(Boolean) : [];
    const folderSegments = parts.length > 1 ? parts.slice(0, -1) : [];
    result.push({ file, folderSegments });
  }
  return result;
}
