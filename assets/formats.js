const outputs=[
 ['BLEND','Box','Sigue editando en Blender','Conserva la escena editable y las animaciones para ajustar materiales, luces y cámaras.'],
 ['GLB','Boxes','Llévalo a un motor 3D o a la web','Exporta geometría con animación para Godot, Unity, Unreal Engine y visores web.'],
 ['FBX','Component','Integra la animación en tu producción','Intercambia modelos y movimiento con Maya, 3ds Max, Unity y Unreal Engine.'],
 ['USD','Layers','Comparte la escena entre aplicaciones','Transfiere modelos con animación a Houdini, Cinema 4D, Maya u Omniverse.'],
 ['OBJ','Cuboid','Intercambia geometría estática','Lleva una malla sin movimiento a otros programas de modelado para retocarla.'],
 ['STL','Shapes','Prepara una pieza para impresión 3D','Exporta el modelo estático o solo las ruinas. Comprueba la escala y la malla en tu laminador antes de imprimir.'],
 ['PNG','Image','Captura una imagen en 4K','Elige el encuadre del visor. Prueba la composición en modo rápido y usa el acabado realista para la imagen final.'],
 ['MP4','Film','Entrega una película o un vídeo de la obra','Elige formato de cine, horizontal, vertical o cuadrado. Graba el montaje final, la construcción con los cursores de los agentes o una simulación de demolición.'],
 ['EDL','Film','Edita en DaVinci Resolve','Importa cortes.edl para separar los planos. El paquete incluye imagen.mov en ProRes de 10 bits y, si hay audio, sonido.wav a 48 kHz y 24 bits.']
];

function showFormat(i) {
  const [type, ic, title, body] = outputs[i];
  $$('[data-output]').forEach((b, k) => b.setAttribute('aria-pressed', i === k));
  $('#outputCard').innerHTML = '<span>' + icon(ic) + ' .' + type.toLowerCase() + '</span><h3>' + title + '</h3><p>' + body + '</p>';
}
$$('[data-output]').forEach((b, i) => b.onclick = () => showFormat(i));
showFormat(0);
