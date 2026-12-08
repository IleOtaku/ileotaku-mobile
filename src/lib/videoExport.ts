import { Directory, File, Paths } from 'expo-file-system';
import { cloudName, uploadClip } from './clipMedia';
import { compileProject, projectProblem, type Compiled, type VideoProject } from './videoProject';
import { validDraftId } from './studio';

export type ExportStage = { stage: 'upload'; clip: number; of: number; percent: number } | { stage: 'render'; percent: number };

/**
 * Uploads any clip that isn't uploaded yet (kept on the project, so a retry never uploads twice),
 * then asks Cloudinary for the finished video and downloads it, which is the moment the render
 * actually happens. Returns the updated project, the delivery URLs and the local MP4.
 */
export async function exportProject(uid: string, project: VideoProject, signal: AbortSignal, onProgress: (s: ExportStage) => void, onUploaded: (p: VideoProject) => void) {
  const problem = projectProblem(project);
  if (problem) throw Error(problem);
  if (!validDraftId(project.id)) throw Error('This project can’t be exported.');
  let next = project;
  const pending = project.clips.map((c, i) => [c, i] as const).filter(([c]) => !c.source.upload);
  for (const [n, [clip]] of pending.entries()) {
    if (signal.aborted) throw Error('Stopped.');
    // The same file used twice (duplicate, split) uploads once.
    const twin = next.clips.find(c => c.source.uri === clip.source.uri && c.source.upload);
    const upload = twin?.source.upload ?? await uploadClip(uid, clip.source, signal, percent => onProgress({ stage: 'upload', clip: n + 1, of: pending.length, percent }));
    next = { ...next, clips: next.clips.map(c => c.source.uri === clip.source.uri ? { ...c, source: { ...c.source, upload, duration: c.source.duration ?? upload.duration, width: c.source.width ?? upload.width, height: c.source.height ?? upload.height } } : c) };
    onUploaded(next);
  }
  const compiled = compileProject(next, cloudName);
  onProgress({ stage: 'render', percent: 0 });
  const uri = await downloadRender(uid, project.id, compiled, signal, percent => onProgress({ stage: 'render', percent }));
  return { project: next, compiled, uri };
}

async function downloadRender(uid: string, id: string, compiled: Compiled, signal: AbortSignal, progress: (n: number) => void) {
  const dir = new Directory(Paths.cache, 'rendered-videos', encodeURIComponent(uid));
  dir.create({ intermediates: true, idempotent: true });
  const destination = new File(dir, `${id}-${Date.now()}.mp4`);
  // Cloudinary answers a fresh transformation with 423 while it renders; wait and ask again.
  for (let attempt = 0; attempt < 40; attempt++) {
    if (signal.aborted) throw Error('Stopped.');
    const task = File.createDownloadTask(compiled.videoUrl, destination, { sessionType: 'foreground', signal, onProgress: ({ bytesWritten, totalBytes }) => { if (totalBytes > 0) progress(Math.min(100, Math.round(bytesWritten / totalBytes * 100))); } });
    try {
      const output = await task.downloadAsync();
      if (output?.exists && output.size > 1024) return output.uri;
    } catch (error) {
      if (signal.aborted) throw error;
    } finally { task.release(); }
    if (destination.exists) destination.delete();
    progress(Math.min(95, 5 + attempt * 3));
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  throw Error('Your video is taking a while to render. Your project is saved; try Export again in a minute.');
}
