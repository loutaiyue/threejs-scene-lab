/** Release resources once even when meshes share geometry, materials or maps. */
export default function disposeGroup(group)
{
    const geometries = new Set()
    const materials = new Set()
    const textures = new Set()
    group.traverse((object) =>
    {
        if(object.geometry) geometries.add(object.geometry)
        if(object.isInstancedMesh) object.dispose()
        if(object.shadow) object.shadow.dispose()
        for(const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : [])
        {
            materials.add(material)
            for(const value of Object.values(material)) if(value && value.isTexture) textures.add(value)
        }
    })
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    textures.forEach((texture) => texture.dispose())
    if(group.parent) group.parent.remove(group)
}
