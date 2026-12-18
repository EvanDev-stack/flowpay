export function shouldEnableMsw(developmentMode: boolean, flag: string | undefined): boolean {
  return developmentMode && flag === "true";
}
