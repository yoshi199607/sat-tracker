import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { ShaderMaterial, TextureLoader, Vector3 } from "three";
import useResizeMap from "./useResizeMap";
import TimeDisplay from "./TimeDisplay";
import { useCurrentTime, useNowGetter } from "../../hooks/useCurrentTime";
import { useOrbitPaths, type PathDatum } from "./useOrbitPaths";
import { useSatelliteLayer, type LayerDatum } from "./useSatelliteLayer";
import type { Station } from "../../lib/astro";
import type { SatEntry } from "../../lib/types";

// Blends the day and night images by the sun direction, in world space. The animation
// loop sets sunDirection from the same solar model the eclipse calculations use.
const dayNightShader = {
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D dayTexture;
      uniform sampler2D nightTexture;
      uniform vec3 sunDirection;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        float intensity = dot(normalize(vWorldNormal), normalize(sunDirection));
        vec4 dayColor = texture2D(dayTexture, vUv);
        vec4 nightColor = texture2D(nightTexture, vUv);
        gl_FragColor = mix(nightColor, dayColor, smoothstep(-0.1, 0.1, intensity));
      }
    `,
};

// Path accessors live outside the component so the globe doesn't rebuild paths on every render
const pathLat = (p: object) => (p as number[])[0];
const pathLng = (p: object) => (p as number[])[1];
const pathAlt = (p: object) => (p as number[])[2];
const pathColor = (d: object) => (d as PathDatum).color;
const pathStroke = (d: object) => (d as PathDatum).stroke;
const pathDashLength = (d: object) => ((d as PathDatum).dashed ? 0.006 : 1);
const pathDashGap = (d: object) => ((d as PathDatum).dashed ? 0.005 : 0);

type Props = {
    satellites: SatEntry[];
    station: Station | null;
    selectedId: string | null;
    follow: boolean;
    onSelect: (id: string) => void;
    /** Overlays positioned over the globe area (toolbar, panel tab). */
    children?: ReactNode;
};

const WorldMap: React.FC<Props> = ({ satellites, station, selectedId, follow, onSelect, children }) => {
    const globeRef = useRef<GlobeMethods | undefined>(undefined);
    const globeContainerRef = useRef<HTMLDivElement | null>(null);
    const { width, height } = useResizeMap({ globeContainerRef });
    const now = useCurrentTime();
    const getNow = useNowGetter();
    const [globeMaterial, setGlobeMaterial] = useState<ShaderMaterial | undefined>();
    const [hoveredId, setHoveredId] = useState<string | null>(null);

    useEffect(() => {
        Promise.all([
            new TextureLoader().loadAsync('./earth-day.jpg'),
            new TextureLoader().loadAsync('./earth-night.jpg'),
        ]).then(([dayTexture, nightTexture]) => {
            setGlobeMaterial(new ShaderMaterial({
                uniforms: {
                    dayTexture: { value: dayTexture },
                    nightTexture: { value: nightTexture },
                    sunDirection: { value: new Vector3(0, 0, 1) },
                },
                vertexShader: dayNightShader.vertexShader,
                fragmentShader: dayNightShader.fragmentShader,
            }));
        });
    }, []);

    const paths = useOrbitPaths(satellites, selectedId, station, now);
    const layer = useSatelliteLayer({ globeRef, satellites, station, selectedId, hoveredId, follow, getNow, globeMaterial });

    const handleClick = useCallback((d: object) => {
        const datum = d as LayerDatum;
        if (datum.kind === 'sat') onSelect(datum.id);
    }, [onSelect]);

    const handleHover = useCallback((d: object | null) => {
        const datum = d as LayerDatum | null;
        setHoveredId(datum?.kind === 'sat' ? datum.id : null);
    }, []);

    return (
        <div ref={globeContainerRef} className="relative h-full flex-1 min-w-0 overflow-hidden">
            <Globe
                ref={globeRef}
                width={width}
                height={height}
                globeMaterial={globeMaterial}
                backgroundImageUrl="./night-sky.png"
                pathsData={paths}
                pathPoints="points"
                pathPointLat={pathLat}
                pathPointLng={pathLng}
                pathPointAlt={pathAlt}
                pathColor={pathColor}
                pathStroke={pathStroke}
                pathDashLength={pathDashLength}
                pathDashGap={pathDashGap}
                pathTransitionDuration={0}
                customLayerData={layer.data}
                customThreeObject={layer.createObject}
                customThreeObjectUpdate={layer.updateObject}
                customLayerLabel={layer.tooltip}
                onCustomLayerClick={handleClick}
                onCustomLayerHover={handleHover}
                pointerEventsFilter={layer.pointerFilter}
            />
            {!selectedId && satellites.length > 0 && (
                <div className="pointer-events-none absolute top-5 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-4 py-1.5 text-sm text-gray-300 backdrop-blur">
                    Click a satellite for ADCS details
                </div>
            )}
            <TimeDisplay />
            {children}
        </div>
    );
};

export default WorldMap;
