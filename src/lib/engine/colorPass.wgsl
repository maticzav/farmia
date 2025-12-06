struct VertexInput {
    @location(0) position: vec3f,
    @location(1) texcoords: vec2f,
    @location(2) normal: vec3f,
}

struct VertexOutput {
    @builtin(position) clipPosition: vec4f,
    @location(0) position: vec3f,
    @location(1) texcoords: vec2f,
    @location(2) normal: vec3f,
    @location(3) shadowPosition: vec4f,
}


struct FragmentOutput {
    @location(0) color: vec4f,
}

// Uniforms

struct CameraUniforms {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
    position: vec3f,
}

struct ModelUniforms {
    modelMatrix: mat4x4f,
    normalMatrix: mat3x3f,
}

struct LightUniforms {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
    position: vec3f,
    color: vec3f,
}

struct MaterialUniforms {
    baseFactor: vec4f,
}

// Bind Groups

@group(0) @binding(0) var<uniform> camera: CameraUniforms;

@group(1) @binding(0) var<uniform> model: ModelUniforms;

@group(2) @binding(0) var<uniform> material: MaterialUniforms;
@group(2) @binding(1) var baseTexture: texture_2d<f32>;
@group(2) @binding(2) var baseSampler: sampler;

@group(3) @binding(0) var<uniform> light: LightUniforms;
@group(3) @binding(1) var shadowTexture: texture_depth_2d;
@group(3) @binding(2) var shadowSampler: sampler_comparison;

// Shaders

@vertex
fn vertex(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;

    let position = model.modelMatrix * vec4(input.position, 1);

    output.position = position.xyz;
    output.clipPosition = camera.projectionMatrix * camera.viewMatrix * position;
    output.shadowPosition = light.projectionMatrix * light.viewMatrix * position;
    
    output.texcoords = input.texcoords;
    output.normal = model.normalMatrix * input.normal;

    return output;
}

const MATERIAL_SPECULAR = vec3(1,1,1);
const MATERIAL_SHININESS = 20.0;

@fragment
fn fragment(input: VertexOutput) -> FragmentOutput {
    var output: FragmentOutput;

    let N = normalize(input.normal);
    let L = normalize(light.position - input.position);
    let V = normalize(camera.position - input.position);
    let R = normalize(reflect(-L, N));


    var baseColor = textureSample(baseTexture, baseSampler, input.texcoords) * material.baseFactor;

    // Lambert
    let diffuseLight = max(dot(N, L), 0.0);

    // Phong
    let specularLight = pow(max(dot(V, R), 0.0), MATERIAL_SHININESS) * MATERIAL_SPECULAR;

    // Ambient
    let ambientLight = vec3(0.2);

    // Shadow
    let shadowPosition = input.shadowPosition.xyz / input.shadowPosition.w;
    let shadowTexcoords = shadowPosition.xy * vec2(0.5, -0.5) + 0.5;
    let shadowFactor = textureSampleCompare(shadowTexture, shadowSampler, shadowTexcoords.xy, shadowPosition.z - 0.002);

    // Fragment Color
    let ambientColor = ambientLight * baseColor.rgb;
    let diffuseColor = diffuseLight * light.color * shadowFactor * baseColor.rgb;
    let specularColor = specularLight * light.color * shadowFactor;
    let finalColor = vec4(ambientColor + diffuseColor + specularColor, baseColor.a);

    // Gamma Correction
    output.color = vec4(pow(finalColor.rgb, vec3(1 / 2.2)), finalColor.a);

    // DEBUG
    // output.color = vec4(shadowFactor, shadowFactor, shadowFactor, 1.0);
    // output.color = vec4(specularColor, 1.0);
    // output.color = vec4(diffuseColor, 1.0);
    // output.color = vec4(ambientColor, 1.0);
    // output.color = finalColor;
    // output.color = vec4(baseColor.rgb, 1.0);

    return output;
}
