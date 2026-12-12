// --- JPSH: GPU WebGL2 8x8 DCT + 4:2:0 Chroma Subsampling JPEG Shader ---

// Precompute 8x8 orthonormal DCT basis: DCT[u * 8 + k] = 0.5 * alpha(u) * cos((2k + 1) * u * PI / 16)
const DCT_VALUES = [];
for (let u = 0; u < 8; u++) {
  const alpha = u === 0 ? Math.SQRT1_2 : 1.0;
  for (let k = 0; k < 8; k++) {
    DCT_VALUES.push((0.5 * alpha * Math.cos(((2 * k + 1) * u * Math.PI) / 16)).toFixed(9));
  }
}
const DCT_GLSL = `const float DCT[64] = float[64](${DCT_VALUES.join(',')});`;

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

function buildFragSrc(body, packed8Bit) {
  return `#version 300 es\n${packed8Bit ? '#define PACKED_8BIT 1\n' : ''}precision highp float;\n${body}`;
}

// Pass 1: Composite over bgColor, RGB -> YCbCr with 4:2:0 chroma subsampling, Horizontal 8-pt DCT
// Reads unflipped Canvas2D texture directly (Y flipped in-shader to avoid UNPACK_FLIP_Y_WEBGL)
const PASS1_BODY = `
uniform sampler2D uSource;
uniform vec2 uInvRes;
uniform int uHeight;
uniform vec3 uBgColor;

out vec4 fragColor;

${DCT_GLSL}

float rgb2y(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 rgb2cbcr(vec3 c) {
  return vec2(
    dot(c, vec3(-0.168736, -0.331264, 0.5)),
    dot(c, vec3( 0.5, -0.418688, -0.081312))
  );
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int bx = px.x & ~7;
  int u = px.x & 7;
  int base = u * 8;
  int srcY = uHeight - 1 - px.y;

  // 4:2:0 chroma subsampling: snap Y to 2x2 block center (hardware bilinear averages 2x2)
  float chromaY = 1.0 - float((px.y & ~1) + 1) * uInvRes.y;

  vec4 sum = vec4(0.0);
  for (int p = 0; p < 4; p++) {
    int k0 = p * 2;
    float chromaX = float(bx + k0 + 1) * uInvRes.x;
    vec4 cs = texture(uSource, vec2(chromaX, chromaY));
    vec2 cbcr = rgb2cbcr(mix(uBgColor, cs.rgb, cs.a));

    vec4 s0 = texelFetch(uSource, ivec2(bx + k0, srcY), 0);
    float y0 = rgb2y(mix(uBgColor, s0.rgb, s0.a)) - 0.5;
    float c0 = DCT[base + k0];

    vec4 s1 = texelFetch(uSource, ivec2(bx + k0 + 1, srcY), 0);
    float y1 = rgb2y(mix(uBgColor, s1.rgb, s1.a)) - 0.5;
    float c1 = DCT[base + k0 + 1];

    sum.x += y0 * c0 + y1 * c1;
    sum.yz += cbcr * (c0 + c1);
    sum.w += s0.a * c0 + s1.a * c1;
  }

#ifdef PACKED_8BIT
  sum = sum * 0.0625 + 0.5;
#endif
  fragColor = sum;
}
`;

// Pass 2: Vertical 8-pt DCT + Standard JPEG Luminance & Chrominance Quantization
const PASS2_BODY = `
uniform sampler2D uInput;
uniform float uQScale;

out vec4 fragColor;

${DCT_GLSL}

// Standard JPEG Annex K Luminance quantization table
const float Q_LUMA[64] = float[64](
  16.0, 11.0, 10.0, 16.0,  24.0,  40.0,  51.0,  61.0,
  12.0, 12.0, 14.0, 19.0,  26.0,  58.0,  60.0,  55.0,
  14.0, 13.0, 16.0, 24.0,  40.0,  57.0,  69.0,  56.0,
  14.0, 17.0, 22.0, 29.0,  51.0,  87.0,  80.0,  62.0,
  18.0, 22.0, 37.0, 56.0,  68.0, 109.0, 103.0,  77.0,
  24.0, 35.0, 55.0, 64.0,  81.0, 104.0, 113.0,  92.0,
  49.0, 64.0, 78.0, 87.0, 103.0, 121.0, 120.0, 101.0,
  72.0, 92.0, 95.0, 98.0, 112.0, 100.0, 103.0,  99.0
);

// Standard JPEG Annex K Chrominance quantization table
const float Q_CHROMA[64] = float[64](
  17.0, 18.0, 24.0, 47.0, 99.0, 99.0, 99.0, 99.0,
  18.0, 21.0, 26.0, 66.0, 99.0, 99.0, 99.0, 99.0,
  24.0, 26.0, 56.0, 99.0, 99.0, 99.0, 99.0, 99.0,
  47.0, 66.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0,
  99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0,
  99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0,
  99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0,
  99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0
);

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int by = px.y & ~7;
  int u = px.x & 7;
  int v = px.y & 7;
  int base = v * 8;

  vec4 dct = vec4(0.0);
  for (int k = 0; k < 8; k++) {
    vec4 val = texelFetch(uInput, ivec2(px.x, by + k), 0);
#ifdef PACKED_8BIT
    val = (val - 0.5) * 16.0;
#endif
    dct += val * DCT[base + k];
  }

  int idx = base + u;
  float qY = clamp(floor((Q_LUMA[idx] * uQScale + 50.0) * 0.01), 1.0, 255.0) / 255.0;
  float qC = clamp(floor((Q_CHROMA[idx] * uQScale + 50.0) * 0.01), 1.0, 255.0) / 255.0;

  vec4 qStep = vec4(qY, qC, qC, qY);
  vec4 quant = floor(dct / qStep + 0.5) * qStep;

#ifdef PACKED_8BIT
  quant = quant * 0.0625 + 0.5;
#endif
  fragColor = quant;
}
`;

// Pass 3: Horizontal 8-pt IDCT
const PASS3_BODY = `
uniform sampler2D uInput;

out vec4 fragColor;

${DCT_GLSL}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int bx = px.x & ~7;
  int x = px.x & 7;

  vec4 sum = vec4(0.0);
  for (int u = 0; u < 8; u++) {
    vec4 val = texelFetch(uInput, ivec2(bx + u, px.y), 0);
#ifdef PACKED_8BIT
    val = (val - 0.5) * 16.0;
#endif
    sum += val * DCT[u * 8 + x];
  }

#ifdef PACKED_8BIT
  sum = sum * 0.0625 + 0.5;
#endif
  fragColor = sum;
}
`;

// Pass 4: Vertical 8-pt IDCT + YCbCr -> RGB
const PASS4_BODY = `
uniform sampler2D uInput;

out vec4 fragColor;

${DCT_GLSL}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int by = px.y & ~7;
  int y = px.y & 7;

  vec4 ycbcra = vec4(0.0);
  for (int v = 0; v < 8; v++) {
    vec4 val = texelFetch(uInput, ivec2(px.x, by + v), 0);
#ifdef PACKED_8BIT
    val = (val - 0.5) * 16.0;
#endif
    ycbcra += val * DCT[v * 8 + y];
  }

  float Y  = ycbcra.x + 0.5;
  float Cb = ycbcra.y;
  float Cr = ycbcra.z;
  float a  = clamp(ycbcra.w, 0.0, 1.0);

  vec3 rgb = clamp(vec3(
    Y + 1.402 * Cr,
    Y - 0.344136 * Cb - 0.714136 * Cr,
    Y + 1.772 * Cb
  ), 0.0, 1.0);

  // Premultiplied alpha so empty 8x8 blocks stay transparent and match the CSS page background
  fragColor = vec4(rgb * a, a);
}
`;

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`JPSH shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl, vs, fsSrc) {
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`JPSH program link error: ${log}`);
  }
  return prog;
}

function parseHexColor(color) {
  if (!color || color === 'transparent' || !color.startsWith('#')) {
    return [0, 0, 0];
  }
  const hex = color.slice(1);
  if (hex.length === 3) {
    return [
      parseInt(hex[0] + hex[0], 16) / 255,
      parseInt(hex[1] + hex[1], 16) / 255,
      parseInt(hex[2] + hex[2], 16) / 255,
    ];
  }
  if (hex.length >= 6) {
    return [
      parseInt(hex.slice(0, 2), 16) / 255,
      parseInt(hex.slice(2, 4), 16) / 255,
      parseInt(hex.slice(4, 6), 16) / 255,
    ];
  }
  return [0, 0, 0];
}

class JpshRenderer {
  constructor() {
    this.canvas = document.getElementById('jpsh-canvas') || document.createElement('canvas');
    this.gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });

    if (!this.gl) {
      this.supported = false;
      return;
    }

    const gl = this.gl;
    this.supported = true;
    this.width = 0;
    this.height = 0;
    this.srcW = 0;
    this.srcH = 0;
    this.lastBgColor = null;
    this.lastQuality = null;

    // Prefer RGBA16F intermediate buffers for lossless DCT precision; fall back to packed RGBA8
    const hasFloatFbo = !!gl.getExtension('EXT_color_buffer_float');
    this.useFloat = hasFloatFbo;
    const packed8Bit = !hasFloatFbo;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    this.prog1 = createProgram(gl, vs, buildFragSrc(PASS1_BODY, packed8Bit));
    this.prog2 = createProgram(gl, vs, buildFragSrc(PASS2_BODY, packed8Bit));
    this.prog3 = createProgram(gl, vs, buildFragSrc(PASS3_BODY, packed8Bit));
    this.prog4 = createProgram(gl, vs, buildFragSrc(PASS4_BODY, packed8Bit));
    gl.deleteShader(vs);

    this.u1 = {
      invRes: gl.getUniformLocation(this.prog1, 'uInvRes'),
      height: gl.getUniformLocation(this.prog1, 'uHeight'),
      bg: gl.getUniformLocation(this.prog1, 'uBgColor'),
    };
    this.u2 = {
      qScale: gl.getUniformLocation(this.prog2, 'uQScale'),
    };

    // Bind constant sampler unit 0 once per program
    gl.useProgram(this.prog1);
    gl.uniform1i(gl.getUniformLocation(this.prog1, 'uSource'), 0);
    gl.useProgram(this.prog2);
    gl.uniform1i(gl.getUniformLocation(this.prog2, 'uInput'), 0);
    gl.useProgram(this.prog3);
    gl.uniform1i(gl.getUniformLocation(this.prog3, 'uInput'), 0);
    gl.useProgram(this.prog4);
    gl.uniform1i(gl.getUniformLocation(this.prog4, 'uInput'), 0);

    // Static GL state
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);

    // Source texture (LINEAR filtering enables free 2x2 box-filter chroma subsampling)
    this.srcTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.fboA = this._createTarget();
    this.fboB = this._createTarget();
  }

  _createTarget() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex };
  }

  resize(w, h) {
    if (!this.supported) return;
    // Align to multiples of 8 for clean 8x8 DCT blocks
    const alignedW = Math.max(8, Math.round(w / 8) * 8);
    const alignedH = Math.max(8, Math.round(h / 8) * 8);
    if (this.width === alignedW && this.height === alignedH) return;

    this.width = alignedW;
    this.height = alignedH;
    this.canvas.width = alignedW;
    this.canvas.height = alignedH;

    const gl = this.gl;
    gl.viewport(0, 0, alignedW, alignedH);

    const internalFmt = this.useFloat ? gl.RGBA16F : gl.RGBA8;
    const type = this.useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    for (const target of [this.fboA, this.fboB]) {
      gl.bindTexture(gl.TEXTURE_2D, target.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, alignedW, alignedH, 0, gl.RGBA, type, null);
    }

    gl.useProgram(this.prog1);
    gl.uniform2f(this.u1.invRes, 1 / alignedW, 1 / alignedH);
    gl.uniform1i(this.u1.height, alignedH);
  }

  render(sourceCanvas, bgColor, quality = 6.0) {
    if (!this.supported) return null;
    const gl = this.gl;
    const w = this.width;
    const h = this.height;
    if (w === 0 || h === 0) return null;

    // Upload source canvas without reallocation or CPU Y-flip
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    if (this.srcW !== sourceCanvas.width || this.srcH !== sourceCanvas.height) {
      this.srcW = sourceCanvas.width;
      this.srcH = sourceCanvas.height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    }

    // Pass 1: Horizontal DCT + 4:2:0 chroma subsampling -> fboA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA.fbo);
    gl.useProgram(this.prog1);
    if (bgColor !== this.lastBgColor) {
      this.lastBgColor = bgColor;
      const [r, g, b] = parseHexColor(bgColor);
      gl.uniform3f(this.u1.bg, r, g, b);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 2: Vertical DCT + Quantization -> fboB
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, this.fboA.tex);
    gl.useProgram(this.prog2);
    if (quality !== this.lastQuality) {
      this.lastQuality = quality;
      const qScale = quality < 50 ? Math.floor(5000 / quality) : 200 - 2 * quality;
      gl.uniform1f(this.u2.qScale, qScale);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 3: Horizontal IDCT -> fboA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, this.fboB.tex);
    gl.useProgram(this.prog3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 4: Vertical IDCT + YCbCr -> RGB -> default framebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.fboA.tex);
    gl.useProgram(this.prog4);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    return this.canvas;
  }
}

export const jpsh = new JpshRenderer();
