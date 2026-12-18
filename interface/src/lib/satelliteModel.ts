// Three.js objects drawn on the globe: a procedural spacecraft per satellite, and the
// ground station marker with its line of sight.
//
// A spacecraft group is posed in LVLH by the animation loop (local +X ram, +Y −orbit
// normal, +Z nadir) and scaled so the model spans about one unit times the group scale.
// Labels, glows and the selection ring keep a constant size on screen: the loop passes
// the local units per screen pixel to setScreenScale().
import * as THREE from 'three';
import type { SatRec } from 'satellite.js';

const SCREEN_PX = { glow: 26, ring: 68, label: 19, axisLabel: 16, station: 12 };
const SELECT_COLOR = 0x4dd0ff;

// ---------- canvas images (shared) and textures (one per object) ----------

const images: Record<string, HTMLCanvasElement> = {};

function image(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    if (!images[key]) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d')!);
        images[key] = c;
    }
    return images[key];
}

function texture(c: HTMLCanvasElement, srgb = true) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

/** Crinkled gold multi-layer insulation. */
const mliImage = () => image('mli', 128, 128, (ctx) => {
    ctx.fillStyle = '#c4943a';
    ctx.fillRect(0, 0, 128, 128);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 320; i++) {
        const light = rand() > 0.5;
        ctx.fillStyle = light ? `rgba(255,226,140,${0.08 + rand() * 0.25})` : `rgba(90,55,10,${0.06 + rand() * 0.2})`;
        ctx.beginPath();
        const x = rand() * 128, y = rand() * 128;
        ctx.moveTo(x, y);
        for (let k = 0; k < 3; k++) ctx.lineTo(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 34);
        ctx.closePath();
        ctx.fill();
    }
});

/** Solar cells: dark blue cells with cut corners on a silver grid. */
const cellImage = () => image('cells', 256, 448, (ctx) => {
    ctx.fillStyle = '#aab2c0';
    ctx.fillRect(0, 0, 256, 448);
    const cols = 4, rows = 7, gap = 5, cut = 9;
    const cw = (256 - gap * (cols + 1)) / cols;
    const ch = (448 - gap * (rows + 1)) / rows;
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = gap + i * (cw + gap), y = gap + j * (ch + gap);
            const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
            g.addColorStop(0, '#22397a');
            g.addColorStop(0.5, '#142a63');
            g.addColorStop(1, '#0d1d4a');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(x + cut, y);
            ctx.lineTo(x + cw - cut, y);
            ctx.lineTo(x + cw, y + cut);
            ctx.lineTo(x + cw, y + ch - cut);
            ctx.lineTo(x + cw - cut, y + ch);
            ctx.lineTo(x + cut, y + ch);
            ctx.lineTo(x, y + ch - cut);
            ctx.lineTo(x, y + cut);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(170,185,215,0.35)';
            ctx.lineWidth = 1;
            for (let k = 1; k < 6; k++) {
                ctx.beginPath();
                ctx.moveTo(x + 3, y + (ch * k) / 6);
                ctx.lineTo(x + cw - 3, y + (ch * k) / 6);
                ctx.stroke();
            }
        }
    }
});

const glowImage = () => image('glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
});

/** Targeting reticle: a circle with four ticks. */
const ringImage = () => image('ring', 128, 128, (ctx) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 5;
    for (const [x1, y1, x2, y2] of [[64, 2, 64, 18], [64, 110, 64, 126], [2, 64, 18, 64], [110, 64, 126, 64]]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
});

const dotImage = () => image('dot', 32, 32, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(16, 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
});

/** White text with a dark halo; tint it with the sprite material's color. */
function textSprite(text: string, weight = 600) {
    const font = `${weight} 40px Inter, system-ui, -apple-system, sans-serif`;
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = font;
    const w = Math.ceil(probe.measureText(text).width + 28);
    const h = 56;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.95)';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(text, w / 2, h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, w / 2, h / 2);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture(c), transparent: true, depthWrite: false, sizeAttenuation: false,
    }));
    sprite.center.set(0.5, -0.35); // draw above the anchor point
    return { sprite, aspect: w / h };
}

function screenSprite(img: HTMLCanvasElement, color: number, opacity: number, additive = false) {
    return new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture(img), color, opacity, transparent: true, depthWrite: false, sizeAttenuation: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
}

// ---------- the spacecraft ----------

interface ShadedMaterial {
    material: THREE.MeshStandardMaterial;
    color: THREE.Color;
    emissive: THREE.Color;
}

export interface SatelliteInfo {
    lat: number;
    lng: number;
    altKm: number;
    shadow: number;
}

export class SatelliteVisual {
    readonly group = new THREE.Group();
    readonly satrec: SatRec;
    readonly name: string;
    info: SatelliteInfo = { lat: 0, lng: 0, altKm: 0, shadow: 0 };

    private shaded: ShadedMaterial[] = [];
    private label: THREE.Sprite;
    private labelAspect: number;
    private glow: THREE.Sprite;
    private ring: THREE.Sprite;
    private annotations = new THREE.Group();
    private axisLabels: { sprite: THREE.Sprite; aspect: number }[] = [];
    private sunArrow: THREE.ArrowHelper;
    private nadirLine: THREE.Line;
    private shadow = -1;
    private selected = false;
    private hovered = false;

    constructor(name: string, satrec: SatRec) {
        this.name = name;
        this.satrec = satrec;
        this.group.add(this.buildModel());

        this.glow = screenSprite(glowImage(), 0xfff0c0, 0.6, true);
        this.ring = screenSprite(ringImage(), SELECT_COLOR, 0.95);
        this.ring.visible = false;
        const label = textSprite(name);
        this.label = label.sprite;
        this.labelAspect = label.aspect;
        this.group.add(this.glow, this.ring, this.label);

        // Body axes (X ram red, Y −orbit normal green, Z nadir blue), sun vector, nadir line
        const axes: [THREE.Vector3, number, string][] = [
            [new THREE.Vector3(1, 0, 0), 0xff5a5a, 'X'],
            [new THREE.Vector3(0, 1, 0), 0x5cff8a, 'Y'],
            [new THREE.Vector3(0, 0, 1), 0x5aa8ff, 'Z'],
        ];
        for (const [dir, color, letter] of axes) {
            this.annotations.add(new THREE.ArrowHelper(dir, new THREE.Vector3(), 0.95, color, 0.16, 0.09));
            const t = textSprite(letter, 700);
            t.sprite.material.color.setHex(color);
            t.sprite.center.set(0.5, 0.5);
            t.sprite.position.copy(dir).multiplyScalar(1.12);
            this.annotations.add(t.sprite);
            this.axisLabels.push(t);
        }
        this.sunArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(), 1.25, 0xffd54a, 0.2, 0.12);
        this.annotations.add(this.sunArrow);
        const nadirGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)]);
        this.nadirLine = new THREE.Line(nadirGeometry, new THREE.LineBasicMaterial({ color: SELECT_COLOR, transparent: true, opacity: 0.55 }));
        this.annotations.add(this.nadirLine);
        this.annotations.visible = false;
        this.group.add(this.annotations);
    }

    private material(params: THREE.MeshStandardMaterialParameters) {
        const material = new THREE.MeshStandardMaterial(params);
        this.shaded.push({ material, color: material.color.clone(), emissive: material.emissive.clone() });
        return material;
    }

    private buildModel() {
        const model = new THREE.Group();
        const mli = this.material({ color: 0xffffff, map: texture(mliImage()), metalness: 0.45, roughness: 0.38 });
        const nadirPlate = this.material({ color: 0x3b3f47, metalness: 0.5, roughness: 0.45 });
        const radiator = this.material({ color: 0xe9ecef, metalness: 0.05, roughness: 0.55 });
        const black = this.material({ color: 0x15171c, metalness: 0.5, roughness: 0.35 });
        const aluminium = this.material({ color: 0xb9bec7, metalness: 0.7, roughness: 0.3 });
        const lens = this.material({ color: 0x0b1d45, metalness: 0.9, roughness: 0.08, emissive: 0x061230 });
        const cellTexture = texture(cellImage());
        const cells = this.material({ color: 0xffffff, map: cellTexture, metalness: 0.35, roughness: 0.28, emissive: 0x050b20 });
        const panelBack = this.material({ color: 0xd6d9de, metalness: 0.1, roughness: 0.6 });

        // Bus. Box faces: +X, −X, +Y, −Y, +Z (nadir), −Z (zenith)
        const bus = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.28), [mli, mli, mli, mli, nadirPlate, radiator]);
        model.add(bus);

        // Earth-observing payload on the nadir face
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.066, 0.07, 28), black);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.z = 0.175;
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.046, 28), lens);
        glass.position.z = 0.2105;
        model.add(barrel, glass);

        // Patch antennas on the nadir face
        for (const x of [-0.07, 0.07]) {
            const patch = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.008), radiator);
            patch.position.set(x, -0.068, 0.143);
            model.add(patch);
        }

        // Star tracker baffles on the zenith side
        for (const sx of [-1, 1]) {
            const baffle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.07, 18), black);
            baffle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.4 * sx, 0.25, -1).normalize());
            baffle.position.set(0.055 * sx, 0.07, -0.168);
            model.add(baffle);
        }

        // Solar wings along ±Y, cells facing zenith
        for (const sy of [-1, 1]) {
            const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 8), aluminium);
            yoke.position.y = sy * 0.145;
            const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.012), [aluminium, aluminium, aluminium, aluminium, panelBack, cells]);
            panel.position.y = sy * 0.36;
            model.add(yoke, panel);
        }
        return model;
    }

    /** k: local units per screen pixel (constant-size sprites). */
    setScreenScale(k: number) {
        this.glow.scale.setScalar(SCREEN_PX.glow * k);
        this.ring.scale.setScalar(SCREEN_PX.ring * k);
        this.label.scale.set(SCREEN_PX.label * k * this.labelAspect, SCREEN_PX.label * k, 1);
        for (const a of this.axisLabels) a.sprite.scale.set(SCREEN_PX.axisLabel * k * a.aspect, SCREEN_PX.axisLabel * k, 1);
    }

    /** f: fraction of the sun hidden by the Earth (0 sunlit, 1 umbra). */
    setShadow(f: number) {
        if (Math.abs(f - this.shadow) < 0.01) return;
        this.shadow = f;
        // Darker in the Earth's shadow, but still readable against the night side
        const k = 1 - 0.5 * f;
        for (const s of this.shaded) {
            s.material.color.copy(s.color).multiplyScalar(k);
            s.material.emissive.copy(s.emissive).multiplyScalar(k);
        }
        const glow = this.glow.material;
        glow.color.setHex(0xfff0c0).lerp(new THREE.Color(0x5b7cff), f);
        glow.opacity = 0.6 - 0.32 * f;
        this.sunArrow.setColor(new THREE.Color(0xffd54a).lerp(new THREE.Color(0x6b5a2a), f));
    }

    get isSelected() {
        return this.selected;
    }

    get isHovered() {
        return this.hovered;
    }

    setSelected(selected: boolean) {
        this.selected = selected;
        this.refreshHighlight();
    }

    setHovered(hovered: boolean) {
        this.hovered = hovered;
        this.refreshHighlight();
    }

    private refreshHighlight() {
        this.annotations.visible = this.selected;
        this.ring.visible = this.selected || this.hovered;
        this.ring.material.opacity = this.selected ? 0.95 : 0.45;
        this.label.material.color.setHex(this.selected ? SELECT_COLOR : this.hovered ? 0xfff3b0 : 0xffffff);
        this.label.renderOrder = this.selected ? 2 : 1;
    }

    /** Sun direction in the satellite's local (LVLH) frame. */
    setSunDirection(dir: THREE.Vector3) {
        this.sunArrow.setDirection(dir);
    }

    /** Length of the nadir line in local units, so that it reaches the ground. */
    setNadirLength(length: number) {
        this.nadirLine.scale.set(1, 1, Math.max(0.01, length));
    }
}

// ---------- ground station marker and line of sight ----------

export class StationOverlay {
    readonly group = new THREE.Group();
    private dot: THREE.Sprite;
    private label: THREE.Sprite | null = null;
    private labelAspect = 1;
    private labelText = '';
    private los: THREE.Line;
    private losPositions: THREE.BufferAttribute;

    constructor() {
        this.dot = screenSprite(dotImage(), 0x7dffb0, 1);
        this.dot.visible = false;
        this.group.add(this.dot);
        const geometry = new THREE.BufferGeometry();
        this.losPositions = new THREE.BufferAttribute(new Float32Array(6), 3);
        geometry.setAttribute('position', this.losPositions);
        this.los = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.85 }));
        this.los.frustumCulled = false;
        this.los.visible = false;
        this.group.add(this.los);
    }

    setStation(name: string, position: THREE.Vector3 | null) {
        this.dot.visible = !!position;
        if (this.label) this.label.visible = !!position;
        if (!position) return;
        this.dot.position.copy(position);
        if (name !== this.labelText) {
            if (this.label) {
                this.group.remove(this.label);
                this.label.material.map?.dispose();
                this.label.material.dispose();
            }
            const t = textSprite(name);
            t.sprite.material.color.setHex(0xc8ffe0);
            this.label = t.sprite;
            this.labelAspect = t.aspect;
            this.labelText = name;
            this.group.add(this.label);
        }
        this.label?.position.copy(position);
    }

    /** k: world units per screen pixel at distance 1 (constant-size sprites). */
    setScreenScale(k: number) {
        this.dot.scale.setScalar(SCREEN_PX.station * k);
        this.label?.scale.set(SCREEN_PX.label * k * this.labelAspect, SCREEN_PX.label * k, 1);
    }

    /** Line from the station to a satellite in view, or hidden. */
    setLineOfSight(from: THREE.Vector3 | null, to: THREE.Vector3 | null) {
        if (!from || !to) {
            this.los.visible = false;
            return;
        }
        this.losPositions.setXYZ(0, from.x, from.y, from.z);
        this.losPositions.setXYZ(1, to.x, to.y, to.z);
        this.losPositions.needsUpdate = true;
        this.los.visible = true;
    }
}
