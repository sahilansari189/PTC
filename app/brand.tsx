import Image from "next/image";
import logo from "./ptclogo.png";

export default function BrandIcon() {
  return (
    <i aria-hidden="true">
      <Image src={logo} alt="" width={112} height={112} loading="eager" />
    </i>
  );
}
