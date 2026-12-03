import { Creator } from "./creator";
import { Viewer, Public } from "./viewer";
import { type Props } from "./shared";
import "./screens.css";

export function Screen({
  space,
  ...props
}: Props & { space: "creator" | "viewer" | "public" }) {
  return (
    <div className={"bs-screen bs-" + space}>
      {space === "creator" ? (
        <Creator {...props} />
      ) : space === "viewer" ? (
        <Viewer {...props} />
      ) : (
        <Public {...props} />
      )}
    </div>
  );
}
export default Screen;
