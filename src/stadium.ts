import { grove } from "./grove";
import { pylons } from "./lighting";
import * as T from "three";
import {
  random,
  batch,
  box,
  mat,
  mesh,
  vec,
  pi,
  paint,
  radial,
  basic,
} from "./world";

function banner(
  scene: T.Scene,
  r: number,
  y: number,
  height: number,
  count: number,
) {
  const t = paint(2048, 128, (c) => {
    const words = [
      "THUNDER   XI",
      "CRICKET   TACTICS",
      "BLAZE   XI",
      "CRICKET   TACTICS",
    ];
    words.forEach((w, i) => {
      c.fillStyle = ["#1047b2", "#152448", "#fa8732", "#142747"][i];
      c.fillRect(512 * i, 0, 512, 128);
      c.fillStyle = i % 2 ? "#c4ff51" : "white";
      c.font = "italic 900 48px Arial";
      c.textAlign = "center";
      c.fillText(w, 512 * i + 256, 82);
    });
  });
  t.wrapS = T.RepeatWrapping;
  t.repeat.x = -count;
  const board = mesh(
    scene,
    new T.CylinderGeometry(r, r, height, 160, 1, true),
    new T.MeshBasicMaterial({ map: t, side: T.BackSide }),
    0,
    y,
  );
  board.rotation.y = 0.14;
}
export function stadium(scene: T.Scene) {
  const metal = mat("#acbed0", { metalness: 0.78, roughness: 0.31 });
  const towers = batch(scene, box, metal, 100);
  const bulbs = mat("#d6e0e9", { emissive: "#eff7ff", emissiveIntensity: 0.3 });
  const cones: T.Mesh[] = [];
  const time = { value: 0 };
  const seats = batch(
    scene,
    new T.PlaneGeometry(0.53, 0.6),
    new T.MeshLambertMaterial(),
    20500,
  );
  const screen = mat("#faf9f1", { roughness: 0.95 });
  for (const side of [1, -1]) {
    const board = mesh(scene, box, screen, 0, 4, side * 76.2);
    board.scale.set(14, 7, 0.4);
    for (let i = -12; i <= 12; i++)
      towers.add(vec(0.55 * i, 4, side * 76.2), vec(0.03, 7, 0.46), "#637389");
  }
  const score = paint(1024, 384, () => {});
  const display = new T.MeshBasicMaterial({ map: score, toneMapped: false });
  for (const a of [0.245, pi + 0.245]) {
    const pos = radial(a, 78, 9.25);
    const back = mesh(scene, box, metal, ...pos.toArray());
    back.rotation.y = -a;
    back.scale.set(17, 6.7, 1);
    const sign = mesh(
      scene,
      new T.PlaneGeometry(16.3, 6),
      display,
      ...radial(a, 77.44, 9.25).toArray(),
    );
    sign.rotation.y = -a;
  }
  const ad = paint(1024, 128, (c) => {
    c.fillStyle = "#122242";
    c.fillRect(0, 0, 1024, 128);
    c.font = "italic 900 67px Arial";
    c.fillStyle = "#d4ff63";
    c.fillText("CRICKET", 45, 88);
    c.fillStyle = "white";
    c.fillText("TACTICS", 355, 88);
    c.fillStyle = "#ff8852";
    c.fillText("///   XI", 753, 88);
    for (let i = 0; i < 128; i += 5) {
      c.fillStyle = "#10142445";
      c.fillRect(0, i, 1024, 1);
    }
  });
  const ads = batch(
    scene,
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: ad, toneMapped: false }),
    48,
  );
  const cushion = batch(scene, box, mat("#ffffff"), 240);
  for (let i = 0; i < 48; i++) {
    const a = (i * 2 * pi) / 48;
    ads.add(
      radial(a, 75.86, 0.68),
      vec(9.88, 1.27, 1),
      i % 2 ? "#9adaff" : "white",
      -a,
    );
  }
  for (let i = 0; i < 240; i++) {
    const a = (i * 2 * pi) / 240;
    cushion.add(
      radial(a, 75.18, 0.12),
      vec(1.94, 0.22, 0.28),
      i % 2 ? "#e3edef" : "#3064cd",
      -a,
    );
  }
  const rnd = random(809),
    frame = batch(scene, box, mat("#ffffff"), 4800),
    lit = batch(scene, box, bulbs, 250);
  const fan = paint(48, 80, (c) => {
    c.fillStyle = "white";
    c.beginPath();
    c.roundRect(3, 26, 42, 60, 14);
    c.fill();
    c.fillStyle = "#d6a982";
    c.beginPath();
    c.arc(24, 15, 13, 0, pi * 2);
    c.fill();
    c.fillStyle = "#44333c";
    c.beginPath();
    c.arc(24, 12, 13, pi, 2 * pi);
    c.fill();
  });
  const crowd = batch(
    scene,
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: fan, alphaTest: 0.47 }),
    20500,
  );
  crowd.obj.material instanceof T.Material &&
    (crowd.obj.material.onBeforeCompile = (s) => {
      s.uniforms.matchTime = time;
      s.vertexShader =
        "uniform float matchTime;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
 #include <begin_vertex>
 float id=float(gl_InstanceID);
 float cheer=sin(matchTime*4.7+id*6.21);
 transformed.y+=.12*cheer*step(.74,fract(id*.75487));
 transformed.x+=.065*sin(matchTime*2.+id)*uv.y;
 `,
        );
    });
  const seatColors = [
    "#243951",
    "#5384d8",
    "#ffd681",
    "#d6d9f6",
    "#fffdf0",
    "#ff7054",
    "#214b8d",
    "#fff",
    "#ffcc37",
  ];
  const dusk = { value: 0 };
  grove(scene, time, dusk);
  const n = 80,
    arc = (2 * pi) / n;
  for (let i = 0; i < n; i++) {
    const a = i * arc;
    const gap = (i + 5) % 20 < 3;
    const height = gap ? 5 : 13 + Math.cos(a * 4) * 1.5;
    const part = (
      r: number,
      h: number,
      w: number,
      dy: number,
      d: number,
      color: string,
      tilt = 0,
    ) => frame.add(radial(a, r, h), vec(w, dy, d), color, -a, tilt);
    part(78, 1, 6.25, 2, 4, "#293653");
    part(81, 3.58, 6.56, 0.35, 8, "#4a5e78", 0.47);
    if (!gap) {
      part(85, 6.24, 6.8, 1.95, 4, "#203254");
      part(85, 8.4, 6.95, 0.5, 8, "#36465a", 0.49);
      part(88, height / 2, 0.26, height, 1, "#aabaca");
      part(84, height, 6.85, 0.43, 14, "#7b8ba4", -0.15);
      part(77.4, height + 0.72, 0.15, 0.35, 14, "#d3dbef", -0.15);
      part(77, height + 1, 6.2, 0.5, 0.35, "#f7f4e8");
      part(80, height - 0.5, 0.19, 0.22, 9, "#233852", -0.19);
      part(84, 6.95, 6.85, 0.28, 6, "#f3e8da");
      if (i % 3 === 0) {
        part(84, height + 1.6, 0.08, 4, 0.08, "#536075");
        part(84, height + 3, 2, 1.05, 0.08, i % 2 ? "#ffaa1b" : "#2869dc");
      }
    }
    for (let k = 0; k < (gap ? 6 : 14); k++) {
      const upper = k >= 7,
        row = k % 7,
        r = (upper ? 81 : 77) + row * 0.86,
        y = (upper ? 7.8 : 2.25) + row * 0.49;
      for (let j = 0; j < 18; j++) {
        const t = a + ((j + rnd() * 0.6) / 18 - 0.5) * arc;
        const pos = radial(t, r, y + rnd() * 0.22);
        const color = seatColors[Math.floor(rnd() * seatColors.length)];
        seats.add(
          radial(t, r + 0.12, y - 0.12),
          vec(1, 1, 1),
          upper ? "#4382cb" : "#bd4524",
          -t,
        );
        crowd.add(pos, vec(0.54, 0.98, 0.24), color, -t);
      }
    }
  }

  banner(scene, 80, 6.2, 1.42, 17);
  const glow = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.19, "#ffeccfa8");
    g.addColorStop(1, "#ffd69400");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const haze = new T.SpriteMaterial({
    map: glow,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0.58,
  });
  for (const a of pylons) {
    const pos = radial(a, 91, 24);
    const dir = vec(-pos.x, -16, -pos.z).normalize();
    for (const side of [-1, 1])
      towers.add(
        radial(a + side * 0.009, 91, 12),
        vec(0.52, 24, 0.52),
        "#bdcce5",
        -a,
      );
    for (let n = 0; n < 11; n++)
      towers.add(
        radial(a, 91, n * 2 + 1),
        vec(2.56, 0.14, 0.16),
        "#b8c5dc",
        -a,
        0,
        n % 2 ? 0.8 : -0.8,
      );
    frame.add(pos, vec(10, 4.6, 0.68), "#304058", -a, -0.2);
    for (let x = -5; x <= 5; x++)
      for (let y = -2; y <= 2; y++) {
        lit.add(
          pos
            .clone()
            .add(vec(x * 0.84, y * 0.84, 0.6).applyAxisAngle(vec(0, 1, 0), -a)),
          vec(0.72, 0.63, 0.23),
          "#fffdf1",
          -a,
        );
      }
    const sprite = new T.Sprite(haze);
    sprite.position.copy(pos).addScaledVector(dir, 2);
    sprite.scale.set(22, 15, 1);
    scene.add(sprite);
    // Integrate illuminated mist along the path through each floodlight volume.
    const beam = new T.ShaderMaterial({
      uniforms: { origin: { value: pos }, direction: { value: dir } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec3 world;
 void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `uniform vec3 origin,direction;varying vec3 world;
 void main(){
 vec3 ray=normalize(world-cameraPosition);float density=0.;
 for(int i=0;i<12;i++){
 vec3 p=world-origin+ray*(float(i)*1.6);float z=dot(p,direction);
 float r=length(p-direction*z)/max(.1,3.8+.18*z);
 if(z>0.&&z<48.)density+=(1.-smoothstep(.35,1.,r))*exp(-z*.076);
 }
 gl_FragColor=vec4(1.,.91,.73,min(.18,density*.035));}`,
    });
    const cone = mesh(scene, new T.CylinderGeometry(12.5, 3.9, 48, 24), beam);
    cones.push(cone);
    cone.position.copy(pos).addScaledVector(dir, 24);
    cone.quaternion.setFromUnitVectors(vec(0, 1, 0), dir);
  }

  let last = "";
  return (
    night: boolean,
    seconds: number,
    team: string,
    runs: number,
    w: number,
    overs: string,
    name: string,
  ) => {
    time.value = seconds;
    dusk.value = Number(night);
    const state = [night, team, runs, w, overs, name].join();
    if (state === last) return;
    last = state;
    bulbs.emissiveIntensity = night ? 7 : 0.25;
    screen.color.set(night ? "#080c15" : "#f9f8ef");
    haze.opacity = night ? 1.25 : 0.23;
    cones.forEach((o) => (o.visible = night));
    const c = score.image.getContext("2d")!;
    c.fillStyle = "#071227";
    c.fillRect(0, 0, 1024, 384);
    c.fillStyle = "#b9fb50";
    c.fillRect(0, 0, 1024, 12);
    c.font = "bold 71px Arial";
    c.fillText(team.toUpperCase(), 40, 97);
    c.fillStyle = "#fff";
    c.font = "900 179px Arial";
    c.fillText(runs + "/" + w, 36, 264, 580);
    c.fillStyle = "#abc7f2";
    c.font = "bold 67px Arial";
    c.fillText("OV " + overs, 586, 238, 400);
    c.font = "bold 54px Arial";
    c.fillText(name.toUpperCase(), 42, 346);
    score.needsUpdate = true;
  };
}
