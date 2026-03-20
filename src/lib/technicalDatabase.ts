export const TECHNICAL_DATABASE = `
Banco de Dados Técnico para Geração de Fotografias Cinematográficas
Versão 5.1

IMPERFEIÇÕES DISPONÍVEIS
Direct camera flash harsh lighting, Motion blur, Slightly out of focus, Heavy grain / sensor noise, Color shift / white balance off, Red eye effect, Slightly tilted frame, Lens flare from light source, Thumb partially in frame, Overexposure, Underexposure, Chromatic aberration, Vignetting, Compression artifacts

ÂNGULOS DE CÂMERA
Low-angle shot, High-angle shot, Eye-level shot, Extreme low-angle shot, Extreme high-angle shot, Worm's-eye view, Bird's-eye view, Dutch angle, Dutch tilt, Canted angle, Overhead angle, Top-down angle, Oblique angle, Side angle, Front angle, Back angle, Three-quarter angle, Profile angle, Diagonal angle, Tilt-up angle, Tilt-down angle, POV angle, Reverse POV angle, Back-to-camera angle

ENQUADRAMENTOS (FRAMING / DISTANCE)
Extreme wide shot, Wide shot, Long shot, Full body shot, Medium long shot, Medium shot, Medium close-up, Close-up, Extreme close-up, Macro shot, Cowboy shot, Knee shot, Shoulder shot, Bust shot, Headshot, Tight shot

COMPOSIÇÃO
Centered composition, Rule-of-thirds composition, Symmetrical shot, Asymmetrical shot, Minimalist shot, Busy composition, Negative space shot, Leading lines shot, Foreground framing shot, Over-the-shoulder shot, Reaction shot, Two-shot, Three-shot, Group shot, Left heavy composition, Right heavy composition

MOVIMENTOS DE CÂMERA (Aesthetic)
Tracking shot aesthetic, Dolly shot style, Crane shot perspective, Boom shot style, Zoom shot aesthetic, Push-in composition, Pull-back composition, Pan shot style, Tilt shot aesthetic, Arc shot composition, 360-degree perspective, Static shot

LENTES / PERSPECTIVAS
Wide-angle lens shot, Ultra-wide lens shot, Fisheye lens shot, Telephoto lens shot, Portrait-lens shot, Macro-lens shot, Tilt-shift lens shot, Anamorphic lens shot

POV ESPECIAIS
First-person perspective, Third-person perspective, Object POV shot, Drone shot perspective, Surveillance camera angle, Security cam perspective, Dashcam perspective, Bodycam perspective, Helmet cam perspective, Microscope viewpoint, Telescope viewpoint

CÂMERAS
IMAX Film, Arriflex 16SR, Arriflex 416, Arri Alexa 35, Sony Venice, Red V-Raptor, Panavision System 65, Contax T2, Ricoh GR III, Hasselblad, Canon R5, Sony A7IV, GoPro Hero

LENTES
Cooke S4, Canon K-35, Hawk V-Lite, Zeiss Ultra Prime, Panavision Primo, Panavision Primo Prime

DISTÂNCIAS FOCAIS
14-16mm, 18mm, 21mm, 24mm, 28mm, 35mm, 38mm, 50mm, 85mm

PALETAS DE COR CINEMATOGRÁFICAS
TEAL & ORANGE, TEAL & AMBER, CYAN & MAGENTA, DESATURATED COOL, WARM GOLDEN, GREEN & AMBER, PASTEL VINTAGE, HIGH CONTRAST B&W, DARK ORANGE, CYAN INSTITUTIONAL, MUTED COOL NOCTURNAL

LIGHTING PRESETS
STUDIO DRAMATIC, NATURAL WINDOW, TUNGSTEN PRACTICAL, NEON NIGHT, GOLDEN HOUR, OVERCAST SOFT, HARSH FLASH, CINEMATIC THREE-POINT, FIRELIGHT LOW-KEY, INSTITUTIONAL FLUORESCENT, HALLWAY PRACTICAL
`;

export async function enrichPrompt(basePrompt: string, ai: any): Promise<string> {
  const parts = [
    { text: `You are an expert cinematic photographer and prompt engineer.
Your goal is to take a base idea for an image and enrich it into a highly detailed, hyper-realistic, cinematic prompt using the provided Technical Database.
Select the most appropriate camera, lens, focal length, lighting, color grading, angle, and composition from the database to match the mood of the base prompt.
Return ONLY the enriched prompt, ready to be sent to an image generation model. Do not include any conversational text.

TECHNICAL DATABASE:
${TECHNICAL_DATABASE}

BASE PROMPT:
${basePrompt}

ENRICHED HYPER-REALISTIC PROMPT:` }
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-pro-preview',
    contents: { parts }
  });

  return response.text || basePrompt;
}
