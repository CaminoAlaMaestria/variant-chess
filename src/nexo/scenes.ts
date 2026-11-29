export const INTRO = {
  name: "intro-arca",
  skipLabel: "Saltar intro",
  playLabel: "Reproducir intro",
  fallback: { title: "El Arca", text: "Comienza tu viaje en Evolution Chess." },
};
export const NYX_TEXT =
  "Has aprendido a perder. Cuenta conmigo, capitán. Nuestra próxima parada es Kairo. Prepárate: con él, un turno puede tener varias jugadas.";
export const NYX_SCENE = {
  name: "nyx-reclutada",
  skipLabel: "Saltar escena",
  playLabel: "Reproducir escena",
  fallback: { title: "NYX se une a la tripulación", text: NYX_TEXT },
};

export const KAIRO_TEXT =
  "Has dominado mi secuencia. Cuenta conmigo, capitán. Nuestra próxima parada es Vega, la maestra del azar. Con ella, el dado propone y tú decides. Prepárate: ahora toca improvisar.";
export const KAIRO_SCENE = {
  name: "kairo-reclutado-v1",
  sourceBase: "/cinematics/KAIRO-presenta-a-VEGA",
  skipLabel: "Saltar escena",
  playLabel: "Reproducir escena",
  fallback: { title: "KAIRO se une a la tripulación", text: KAIRO_TEXT },
};
