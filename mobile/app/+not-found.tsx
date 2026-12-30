import { Redirect, usePathname } from "expo-router";
import { routeFor } from "../src/nav/routes";

/** A path with another spelling of a screen (/@ana, a trailing slash) opens it; anything else goes home. */
export default function NotFound() {
  const pathname = usePathname();
  const target = routeFor(pathname);
  return <Redirect href={(target && target !== pathname ? target : "/") as never} />;
}
