import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Suspense, type ReactNode } from "react";
import type { BuildingProps } from "../BuildingPreview";
import { COLORS, COMMUNITY_COLORS } from "@/lib/city-colors";
import { resolveLandmark } from "@/lib/landmarks";
import { Landmark, frameFor } from "./Landmark";
import { CompanyBuilding, EducationBuilding, companyKind, companyColor, COMPANY_LABEL_Y } from "./Institutions";
import { CommunityHub, HUB_TOP, hubKind } from "./Community";

const noop = () => {};
const origin: [number,number,number] = [0,0,0];

function Stage({ height, radius, color, reset, children }: {
  height: number; radius: number; color: string; reset: number; children: ReactNode;
}) {
  const size = useThree(state => state.size);
  const zoom = Math.min(size.width / (radius * 2.5), size.height / (height + radius * 0.85 + 1));
  return <>
    <OrthographicCamera key={"camera" + reset} makeDefault position={[12, 10, 29]} zoom={zoom} near={0.1} far={120}/>
    <OrbitControls key={reset} makeDefault enablePan={false} enableZoom={false}
      minPolarAngle={0.64} maxPolarAngle={1.52} target={[0,0,0]} />
    <ambientLight intensity={0.55} color="#90eaff" />
    <directionalLight position={[20,30,10]} intensity={1.5} color="#ff0055"/>
    <directionalLight position={[-12,16,14]} intensity={1.4} color="#bfedff"/>
    <group position={[0,-height * 0.46,0]}>
      <mesh position={[0,-0.19,0]}>
        <cylinderGeometry args={[radius,radius*0.96,0.32,80]}/>
        <meshStandardMaterial color="#122335" metalness={0.55} roughness={0.4}/>
      </mesh>
      <mesh rotation={[-Math.PI / 2,0,0]} position={[0,-0.02,0]}>
        <ringGeometry args={[radius-0.055,radius,80]}/>
        <meshBasicMaterial color={color} toneMapped={false}/>
      </mesh>
      <Suspense fallback={null}>{children}</Suspense>
    </group>
  </>;
}

type Props = BuildingProps & { reduced: boolean; active: boolean; reset: number };

function Building({ category, item, index, reduced, reset }: Props) {
  const color = COLORS[index % COLORS.length];
  if (category === "projects") {
    const spec = resolveLandmark(item);
    const frame = frameFor(spec);
    return <Stage height={frame.top + 3} radius={Math.max(3.7,Math.hypot(frame.bounds.w,frame.bounds.d)/2 + 0.45)} color={color} reset={reset}>
      <Landmark project={item} spec={spec} color={color} reducedMotion={reduced} standalone isSelected isRelated={false}
        placement={{ id: item.id, x:0, z:0, angle:0, radius:0, rotationY:0, district:spec.district }} onSelect={noop}/>
    </Stage>;
  }
  if (category === "experience") {
    return <Stage height={COMPANY_LABEL_Y[companyKind(item)]} radius={4.6} color={companyColor(item,color)} reset={reset}>
      <CompanyBuilding exp={item} position={origin} rotation={origin} themeColor={color} isCurrent showLabel={false} reducedMotion={reduced}/>
    </Stage>;
  }
  if (category === "education") {
    return <Stage height={11.4} radius={7.6} color={String(item.color || "#ff8c00")} reset={reset}>
      <EducationBuilding edu={item} position={origin} rotation={origin} reducedMotion={reduced} showLabel={false}/>
    </Stage>;
  }
  const entry = item as NonNullable<import("@/lib/portfolio").Portfolio["volunteer"]>[number];
  const kind = hubKind(entry);
  const accent = entry.color || COMMUNITY_COLORS[index % COMMUNITY_COLORS.length];
  return <Stage height={HUB_TOP[kind]} radius={4} color={accent} reset={reset}>
    <CommunityHub entry={entry} kind={kind} color={accent} position={origin} rotationY={0} active
      reducedMotion={reduced} showLabel={false} onSelect={noop}/>
  </Stage>;
}

export default function BuildingModel(props: Props) {
  return <Canvas dpr={[1,1.5]} gl={{ antialias:true }} frameloop={!props.active ? "never" : props.reduced ? "demand" : "always"}>
    <Building {...props}/>
  </Canvas>;
}
