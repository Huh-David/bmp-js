interface CodeColors {
  text: string;
  background: string;
  comment: string;
  keyword: string;
  string: string;
  constant: string;
}

function createTheme(name: string, type: "light" | "dark", colors: CodeColors) {
  return {
    name,
    type,
    colors: { "editor.foreground": colors.text, "editor.background": colors.background },
    settings: [
      { settings: { foreground: colors.text, background: colors.background } },
      { scope: ["comment"], settings: { foreground: colors.comment } },
      {
        scope: ["keyword", "storage", "support.type.primitive"],
        settings: { foreground: colors.keyword },
      },
      { scope: ["keyword.operator"], settings: { foreground: colors.text } },
      { scope: ["string"], settings: { foreground: colors.string } },
      {
        scope: ["constant.numeric", "constant.language"],
        settings: { foreground: colors.constant },
      },
    ],
  };
}

export const albumLight = createTheme("album-light", "light", {
  text: "#12241f",
  background: "#e4eee9",
  comment: "#4b655c",
  keyword: "#a01038",
  string: "#1f3fae",
  constant: "#7a4300",
});

export const albumDark = createTheme("album-dark", "dark", {
  text: "#e6efeb",
  background: "#142b23",
  comment: "#9db3aa",
  keyword: "#ff9db3",
  string: "#a9c1ff",
  constant: "#f0c27a",
});
