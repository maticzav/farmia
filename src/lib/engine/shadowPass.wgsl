struct VertexInput {
    @location(0) position: vec4f,
}

struct VertexOutput {
    @builtin(position) position: vec4f,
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


// Bind Groups

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> model: ModelUniforms;

// Shaders

@vertex
fn vertex(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;

    output.position = camera.projectionMatrix * 
        camera.viewMatrix * 
        model.modelMatrix * 
        input.position;


    return output;
}
