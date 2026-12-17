/**
 * Minimal glTF binary container reader used by the asset validator.
 * It parses the GLB envelope and the glTF JSON chunk, then reports the
 * structural problems that would break the runtime loader.
 */

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_TYPE_JSON = 0x4e4f534a; // "JSON"
const CHUNK_TYPE_BIN = 0x004e4942; // "BIN\0"

const COMPONENT_TYPES: ReadonlySet<number> = new Set([
  5120, 5121, 5122, 5123, 5125, 5126,
]);
const ACCESSOR_TYPES: ReadonlySet<string> = new Set([
  "SCALAR",
  "VEC2",
  "VEC3",
  "VEC4",
  "MAT2",
  "MAT3",
  "MAT4",
]);
const MODE_TRIANGLES = 4;

export interface GltfPrimitive {
  readonly attributes: Readonly<Record<string, number>>;
  readonly indices?: number;
  readonly material?: number;
  readonly mode?: number;
}

export interface GltfMesh {
  readonly name?: string;
  readonly primitives: readonly GltfPrimitive[];
  readonly extras?: Readonly<Record<string, unknown>>;
}

export interface GltfAccessor {
  readonly bufferView?: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly count: number;
  readonly type: string;
  readonly normalized?: boolean;
  readonly min?: readonly number[];
  readonly max?: readonly number[];
}

export interface GltfBufferView {
  readonly buffer: number;
  readonly byteOffset?: number;
  readonly byteLength: number;
  readonly byteStride?: number;
}

export interface GltfBuffer {
  readonly byteLength: number;
  readonly uri?: string;
}

export interface GltfJson {
  readonly asset: { readonly version: string; readonly generator?: string };
  readonly scene?: number;
  readonly scenes?: readonly {
    readonly nodes?: readonly number[];
    readonly extras?: Readonly<Record<string, unknown>>;
  }[];
  readonly nodes?: readonly {
    readonly name?: string;
    readonly mesh?: number;
    readonly children?: readonly number[];
    readonly extras?: Readonly<Record<string, unknown>>;
  }[];
  readonly meshes?: readonly GltfMesh[];
  readonly accessors?: readonly GltfAccessor[];
  readonly bufferViews?: readonly GltfBufferView[];
  readonly buffers?: readonly GltfBuffer[];
  readonly materials?: readonly { readonly name?: string }[];
}

export interface GlbDocument {
  readonly version: number;
  readonly declaredLength: number;
  readonly json: GltfJson;
  readonly jsonChunkLength: number;
  readonly binaryChunkLength: number;
  readonly meshNames: readonly string[];
}

export class GlbParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GlbParseError";
  }
}

function readChunk(view: DataView, offset: number, limit: number): {
  type: number;
  length: number;
  dataOffset: number;
} {
  if (offset + 8 > limit) {
    throw new GlbParseError(
      `chunk header at byte ${offset} runs past the end of the file`,
    );
  }
  const length = view.getUint32(offset, true);
  const type = view.getUint32(offset + 4, true);
  if (length % 4 !== 0) {
    throw new GlbParseError(
      `chunk at byte ${offset} has a length of ${length}, which is not a multiple of 4`,
    );
  }
  if (offset + 8 + length > limit) {
    throw new GlbParseError(
      `chunk at byte ${offset} claims ${length} bytes but the file is too short`,
    );
  }
  return { type, length, dataOffset: offset + 8 };
}

export function parseGlb(bytes: Uint8Array): GlbDocument {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 12) {
    throw new GlbParseError("file is shorter than the 12 byte GLB header");
  }
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    throw new GlbParseError(
      `expected the "glTF" magic number, found 0x${magic.toString(16)}`,
    );
  }
  const version = view.getUint32(4, true);
  if (version !== 2) {
    throw new GlbParseError(`unsupported GLB container version ${version}`);
  }
  const declaredLength = view.getUint32(8, true);
  if (declaredLength !== view.byteLength) {
    throw new GlbParseError(
      `header declares ${declaredLength} bytes but the file holds ${view.byteLength}`,
    );
  }

  let offset = 12;
  let jsonChunkLength = 0;
  let binaryChunkLength = 0;
  let json: GltfJson | null = null;
  while (offset < view.byteLength) {
    const chunk = readChunk(view, offset, view.byteLength);
    if (chunk.type === CHUNK_TYPE_JSON) {
      if (json) {
        throw new GlbParseError("the file contains more than one JSON chunk");
      }
      jsonChunkLength = chunk.length;
      const text = new TextDecoder("utf-8").decode(
        bytes.subarray(chunk.dataOffset, chunk.dataOffset + chunk.length),
      );
      const parsed: unknown = JSON.parse(text.replaceAll("\u0000", ""));
      if (typeof parsed !== "object" || parsed === null) {
        throw new GlbParseError("the JSON chunk does not contain an object");
      }
      json = parsed as GltfJson;
    } else if (chunk.type === CHUNK_TYPE_BIN) {
      binaryChunkLength = chunk.length;
    }
    offset = chunk.dataOffset + chunk.length;
  }

  if (!json) {
    throw new GlbParseError("the file has no JSON chunk");
  }
  if (jsonChunkLength === 0) {
    throw new GlbParseError("the JSON chunk is empty");
  }

  const meshNames = (json.meshes ?? []).map((mesh, index) =>
    mesh.name ? mesh.name : `mesh_${index}`,
  );

  return {
    version,
    declaredLength,
    json,
    jsonChunkLength,
    binaryChunkLength,
    meshNames,
  };
}

/** Structural problems of a parsed GLB. An empty list means the file is sound. */
export function validateGlb(document: GlbDocument): string[] {
  const problems: string[] = [];
  const json = document.json;

  if (!json.asset || !json.asset.version) {
    problems.push("asset.version is missing");
  } else if (!json.asset.version.startsWith("2.")) {
    problems.push(`asset.version is "${json.asset.version}", expected "2.x"`);
  }

  const meshes = json.meshes ?? [];
  if (meshes.length === 0) {
    problems.push("the file contains no meshes");
  }

  const accessors = json.accessors ?? [];
  const bufferViews = json.bufferViews ?? [];
  const buffers = json.buffers ?? [];

  const seenMeshNames = new Set<string>();
  meshes.forEach((mesh, meshIndex) => {
    const label = mesh.name ? `"${mesh.name}"` : `mesh ${meshIndex}`;
    if (mesh.name) {
      if (seenMeshNames.has(mesh.name)) {
        problems.push(`mesh name "${mesh.name}" is used more than once`);
      }
      seenMeshNames.add(mesh.name);
    }
    if (!mesh.primitives || mesh.primitives.length === 0) {
      problems.push(`${label} has no primitives`);
      return;
    }
    mesh.primitives.forEach((primitive, primitiveIndex) => {
      const positionIndex = primitive.attributes?.POSITION;
      if (typeof positionIndex !== "number") {
        problems.push(
          `${label} primitive ${primitiveIndex} has no POSITION attribute`,
        );
        return;
      }
      const position = accessors[positionIndex];
      if (!position) {
        problems.push(
          `${label} primitive ${primitiveIndex} points at missing accessor ${positionIndex}`,
        );
        return;
      }
      if (position.type !== "VEC3") {
        problems.push(
          `${label} primitive ${primitiveIndex} POSITION accessor has type "${position.type}", expected "VEC3"`,
        );
      }
      if (position.componentType !== 5126) {
        problems.push(
          `${label} primitive ${primitiveIndex} POSITION accessor has componentType ${position.componentType}, expected 5126`,
        );
      }
      if (position.count <= 0) {
        problems.push(
          `${label} primitive ${primitiveIndex} POSITION accessor is empty`,
        );
      }
      if (typeof primitive.indices === "number") {
        const indices = accessors[primitive.indices];
        if (!indices) {
          problems.push(
            `${label} primitive ${primitiveIndex} points at missing index accessor ${primitive.indices}`,
          );
        } else {
          const highest = indices.max?.[0];
          if (typeof highest === "number" && highest >= position.count) {
            problems.push(
              `${label} primitive ${primitiveIndex} uses vertex ${highest} but the position accessor only holds ${position.count} vertices`,
            );
          }
          if (primitive.mode === MODE_TRIANGLES && indices.count % 3 !== 0) {
            problems.push(
              `${label} primitive ${primitiveIndex} has ${indices.count} indices, which is not a multiple of 3`,
            );
          }
        }
      }
    });
  });

  accessors.forEach((accessor, index) => {
    if (!COMPONENT_TYPES.has(accessor.componentType)) {
      problems.push(
        `accessor ${index} has an unknown componentType ${accessor.componentType}`,
      );
    }
    if (!ACCESSOR_TYPES.has(accessor.type)) {
      problems.push(`accessor ${index} has an unknown type "${accessor.type}"`);
    }
    if (accessor.count <= 0) {
      problems.push(`accessor ${index} is empty`);
    }
    if (
      typeof accessor.bufferView === "number" &&
      accessor.bufferView >= bufferViews.length
    ) {
      problems.push(
        `accessor ${index} points at missing bufferView ${accessor.bufferView}`,
      );
    }
  });

  bufferViews.forEach((view, index) => {
    const buffer = buffers[view.buffer];
    if (!buffer) {
      problems.push(`bufferView ${index} points at missing buffer ${view.buffer}`);
      return;
    }
    const start = view.byteOffset ?? 0;
    if (start + view.byteLength > buffer.byteLength) {
      problems.push(
        `bufferView ${index} runs past the end of buffer ${view.buffer}`,
      );
    }
  });

  if (buffers.length === 0) {
    problems.push("the file declares no buffers");
  } else {
    const declared = buffers[0]?.byteLength ?? 0;
    if (declared > document.binaryChunkLength) {
      problems.push(
        `buffer 0 declares ${declared} bytes but the binary chunk holds ${document.binaryChunkLength}`,
      );
    }
  }

  return problems;
}
