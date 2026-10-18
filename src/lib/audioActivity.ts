// Audio ownership prevents a voice preview from changing the session during a call.
let owner: { kind: "recording" | "call"; token: symbol } | undefined;
export function audioActivity() {
  return owner?.kind;
}
export function claimAudio(kind: "recording" | "call") {
  if (owner)
    throw Error(
      owner.kind === "call"
        ? "Finish your call before recording or playing a voice note."
        : "Finish your voice note before starting a call.",
    );
  const token = Symbol(kind);
  owner = { kind, token };
  return () => {
    if (owner?.token === token) owner = undefined;
  };
}
