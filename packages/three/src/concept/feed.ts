// Earth close-ups are up to 20 million pixels each, and a scene may need four. Uploaded whole, they stop the picture of the
// playing scene for half a second. Here they go to the GPU in strips, one per frame.
import type { Texture, WebGLRenderer } from "three";

/** Pixels per strip. */
const STRIP = 1.6e6;

/** Uploads one image in strips. `gone`: the scene it was for is no longer wanted; three.js then uploads it whole when needed. */
export async function feed(gl: WebGLRenderer, t: Texture, frame: () => Promise<void>, gone: () => boolean): Promise<void> {
  const image = t.image as ImageBitmap | undefined, own = gl.properties.get(t) as { __webglTexture?: WebGLTexture; __version?: number };
  if (!image || own.__version === t.version || Math.max(image.width, image.height) > gl.capabilities.maxTextureSize) return;
  const c = gl.getContext() as WebGL2RenderingContext, rows = Math.max(64, Math.floor(STRIP / image.width));
  t.source.dataReady = false; gl.initTexture(t); // reserves the memory only
  for (let y = 0; y < image.height; y += rows) {
    await frame();
    if (gone()) { t.source.dataReady = true; t.needsUpdate = true; return; }
    gl.state.bindTexture(c.TEXTURE_2D, own.__webglTexture!);
    c.pixelStorei(c.UNPACK_SKIP_ROWS, y); c.texSubImage2D(c.TEXTURE_2D, 0, 0, y, image.width, Math.min(rows, image.height - y), c.RGBA, c.UNSIGNED_BYTE, image); c.pixelStorei(c.UNPACK_SKIP_ROWS, 0);
    if (y + rows >= image.height) c.generateMipmap(c.TEXTURE_2D);
    gl.state.unbindTexture();
  }
  t.source.dataReady = true;
}
