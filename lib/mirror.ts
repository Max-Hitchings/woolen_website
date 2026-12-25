/** The camera's picture behind the hat, and the head that hides part of it. */

/** The face tracker assumes a camera that sees 63 degrees from top to bottom. */
export const FOCUS = 1 / Math.tan((63 * Math.PI) / 360);

export const program = (gl: WebGL2RenderingContext, vert: string, frag: string, define = "") => {
  const p = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text.replace("300 es", `300 es${define}`));
    gl.compileShader(shader);
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  return p;
};

const PICTURE_VERT = `#version 300 es
in vec2 aAt; uniform vec2 uFit; out vec2 vAt;
void main() { vAt = vec2(.5 - aAt.x * .5, .5 - aAt.y * .5); gl_Position = vec4(aAt * uFit, .9999, 1.); }`;
const PICTURE_FRAG = `#version 300 es
precision mediump float; in vec2 vAt; uniform sampler2D uPicture; out vec4 color;
void main() { color = vec4(texture(uPicture, vAt).rgb, 1.); }`;

const HEAD_VERT = `#version 300 es
in vec3 aAt; uniform mat4 uView; out vec3 vAt;
void main() { vAt = aAt; gl_Position = uView * vec4(aAt, 1.); }`;
/** The head itself is not drawn. It keeps the hat from showing through it, and carries the shade under the brim. */
const HEAD_FRAG = `#version 300 es
precision mediump float; in vec3 vAt; out vec4 color;
void main() {
  float a = .46 * smoothstep(-6., 52., vAt.y) * smoothstep(-30., 40., vAt.z);
  color = vec4(vec3(.1, .06, .04) * a, a);
}`;

/** An average head with its ears and a little hair, in mm, in the face tracker's own axes. */
const HEAD = { middle: [0, 22, -46], side: 96, up: 122, down: 126, front: 97 };

export class Mirror {
  private picturing: WebGLProgram;
  private heading: WebGLProgram;
  private quad: WebGLVertexArrayObject;
  private ball: WebGLVertexArrayObject;
  private points: number;
  private texture: WebGLTexture;

  constructor(private gl: WebGL2RenderingContext) {
    this.picturing = program(gl, PICTURE_VERT, PICTURE_FRAG);
    this.heading = program(gl, HEAD_VERT, HEAD_FRAG);
    const vao = (p: WebGLProgram, data: number[], size: number) => {
      const v = gl.createVertexArray()!;
      gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(p, "aAt");
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      return v;
    };
    this.quad = vao(this.picturing, [-1, -1, 1, -1, -1, 1, 1, 1], 2);
    const ball: number[] = [];
    const [R, C] = [24, 48];
    const point = (r: number, c: number) => {
      const [a, b] = [(r / R) * Math.PI, (c / C) * 2 * Math.PI];
      const y = Math.cos(a);
      const { middle, side, up, down, front } = HEAD;
      ball.push(
        middle[0] + side * Math.sin(a) * Math.sin(b),
        middle[1] + (y > 0 ? up : down) * y,
        middle[2] + front * Math.sin(a) * Math.cos(b),
      );
    };
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++)
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) point(r + i, c + j);
    this.ball = vao(this.heading, ball, 3);
    this.points = ball.length / 3;
    this.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.useProgram(this.picturing);
    gl.uniform1i(gl.getUniformLocation(this.picturing, "uPicture"), 3);
  }

  picture(video: HTMLVideoElement, x: number, y: number) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.useProgram(this.picturing);
    gl.uniform2f(gl.getUniformLocation(this.picturing, "uFit"), x, y);
    gl.bindVertexArray(this.quad);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
  }

  head(view: Float32Array) {
    const { gl } = this;
    gl.useProgram(this.heading);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.heading, "uView"), false, view);
    gl.bindVertexArray(this.ball);
    // Only its near side, or the shade would be laid on twice.
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, this.points);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
  }
}
