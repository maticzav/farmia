struct VertexInput {
    @location(0) position: vec4f,
    @location(1) texcoords: vec2f,
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(1) texcoords: vec2f,
}

struct FragmentOutput {
    @location(0) color: vec4f,
}

@group(0) @binding(0) var<uniform> matrix: mat4x4f;
@group(0) @binding(1) var woodTexture: texture_2d<f32>;
@group(0) @binding(2) var clothTexture: texture_2d<f32>;
@group(0) @binding(3) var baseSampler: sampler;

@vertex
fn vertex(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;

    output.position = matrix * input.position;
    output.texcoords = input.texcoords;

    return output;
}

@fragment
fn fragment(input: VertexOutput) -> FragmentOutput {
    var output: FragmentOutput;

    var wood: vec4f = textureSample(woodTexture, baseSampler, input.texcoords);
    var cloth: vec4f = textureSample(clothTexture, baseSampler, input.texcoords);

    output.color = wood - cloth;

    return output;
}
