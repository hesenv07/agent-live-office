// Prosedural poza: rig-dən asılı olmayan "bone aim". Oturma, yazma, yatma.
// İstiqamətlər personajın lokal fəzasındadır (+z irəli, +x personajın solu, +y yuxarı).
import * as THREE from 'three';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qI = new THREE.Quaternion();
// L() üçün vektor hovuzu: kadr başına yeni obyekt yaratmırıq (aim() istiqaməti dərhal kopyalayır)
const POOL = Array.from({ length: 64 }, () => new THREE.Vector3()); let pi = 0;

export function findBones(root) {
  const b = {};
  root.traverse((o) => { b[o.name.replace(/\./g, '')] = o; }); // GLTFLoader '.'-ni silir
  const pick = (...names) => names.map((n) => b[n.replace(/\./g, '')]).find(Boolean);
  return {
    hips: pick('Hips'), torso: pick('Torso'), chest: pick('Chest', 'Torso'), neck: pick('Neck'), head: pick('Head'),
    upperArmL: pick('UpperArm.L'), lowerArmL: pick('LowerArm.L'), handL: pick('Wrist.L', 'Palm.L'),
    upperArmR: pick('UpperArm.R'), lowerArmR: pick('LowerArm.R'), handR: pick('Wrist.R', 'Palm.R'),
    upperLegL: pick('UpperLeg.L'), lowerLegL: pick('LowerLeg.L'), lowerLegLEnd: pick('LowerLeg.L_end'), footL: pick('Foot.L'),
    upperLegR: pick('UpperLeg.R'), lowerLegR: pick('LowerLeg.R'), lowerLegREnd: pick('LowerLeg.R_end'), footR: pick('Foot.R'),
    headEnd: pick('Head_end'),
  };
}

// bone-u child-a doğru istiqaməti dirWorld olacaq şəkildə fırlat (weight 0..1)
export function aim(bone, child, dirWorld, weight = 1) {
  if (!bone || !child || weight <= 0) return;
  bone.getWorldPosition(v1);
  child.getWorldPosition(v2);
  const cur = v2.sub(v1).normalize();
  q1.setFromUnitVectors(cur, v3.copy(dirWorld).normalize());
  if (weight < 1) q1.slerp(qI, 1 - weight);
  bone.getWorldQuaternion(q2).premultiply(q1);
  bone.parent.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

const firstChildBone = (b) => b && b.children.find((c) => c.isBone || c.type === 'Bone' || c.children.length || /_end$/.test(c.name));

/**
 * pose: { sit, type, sleep, rest, sip } oturma çəkiləri + { wave, carry, brew, mop, sweep } ayaq üstə çəkilər (0..1),
 * t – vaxt (san), rootQ – personajın dünya quaternion-u
 */
export function applyPose(B, w, t, rootQ, phase = 0, waiting = false) {
  const L = (x, y, z) => POOL[pi++ & 63].set(x, y, z).applyQuaternion(rootQ);
  const sit = w.sit || 0;
  if (sit > 0.001) {
    // Ayaqlar: bud irəli, baldır aşağı
    aim(B.upperLegL, B.lowerLegL, L(0.08, -0.08, 1), sit);
    aim(B.upperLegR, B.lowerLegR, L(-0.08, -0.08, 1), sit);
    aim(B.lowerLegL, B.lowerLegLEnd || firstChildBone(B.lowerLegL), L(0.02, -1, 0.12), sit);
    aim(B.lowerLegR, B.lowerLegREnd || firstChildBone(B.lowerLegR), L(-0.02, -1, 0.12), sit);
    // IK ayaq sümükləri (Root altında) baldırın ucuna köçür
    for (const [foot, end] of [[B.footL, B.lowerLegLEnd], [B.footR, B.lowerLegREnd]]) {
      if (!foot || !end) continue;
      if (isDescendant(foot, B.lowerLegL) || isDescendant(foot, B.lowerLegR)) continue;
      end.getWorldPosition(v1);
      const target = foot.parent.worldToLocal(v2.copy(v1));
      foot.position.lerp(target, sit);
      foot.updateMatrixWorld(true);
    }
  }
  const type = (w.type || 0) * sit;
  const sleep = (w.sleep || 0) * sit;
  const rest = (w.rest || 0) * sit;
  const sip = (w.sip || 0) * sit;
  if (sleep > 0.001) {
    aim(B.chest || B.torso, B.neck, L(0, 0.55, 1), sleep);
    aim(B.neck, B.head, L(0, 0.2, 1), sleep);
    aim(B.upperArmL, B.lowerArmL, L(0.35, -0.35, 1), sleep);
    aim(B.upperArmR, B.lowerArmR, L(-0.35, -0.35, 1), sleep);
    aim(B.lowerArmL, B.handL, L(-1, 0.05, 0.25), sleep);
    aim(B.lowerArmR, B.handR, L(1, 0.05, 0.25), sleep);
  }
  if (type > 0.001) {
    // aktiv yazma: gövdə irəli, əllər sürətli, baş monitora
    const k = 15 + phase;
    const a = Math.sin(t * k) * 0.14, b = Math.sin(t * k * 1.13 + 2.1) * 0.14;
    aim(B.chest || B.torso, B.neck, L(0, 1, 0.32 + Math.sin(t * 2.2 + phase) * 0.04), type * 0.8);
    aim(B.upperArmL, B.lowerArmL, L(0.22, -0.72, 0.6), type);
    aim(B.upperArmR, B.lowerArmR, L(-0.22, -0.72, 0.6), type);
    aim(B.lowerArmL, B.handL, L(-0.3, -0.08 + a, 1), type);
    aim(B.lowerArmR, B.handR, L(0.3, -0.08 + b, 1), type);
    aim(B.neck, B.head, L(Math.sin(t * 0.9 + phase) * 0.08, 1, 0.22 + Math.sin(t * 5 + phase) * 0.03), type * 0.7);
  }
  if (rest > 0.001) {
    // rahat oturma: arxaya söykənib, əllər dizdə, baş ətrafa baxır
    aim(B.chest || B.torso, B.neck, L(0, 1, -0.12), rest * 0.7);
    // qollar rahat: dirsəklər bədən yanında, qollar masanın kənarına/dizə
    aim(B.upperArmL, B.lowerArmL, L(0.12, -0.92, 0.38), rest);
    aim(B.upperArmR, B.lowerArmR, L(-0.12, -0.92, 0.38), rest);
    aim(B.lowerArmL, B.handL, L(-0.22, -0.45, 1), rest);
    aim(B.lowerArmR, B.handR, L(0.22, -0.45, 1), rest);
    const look = Math.sin(t * 0.27 + phase * 3) * 0.45 + Math.sin(t * 0.11 + phase) * 0.2;
    const tilt = waiting ? 0.25 : 0;
    aim(B.neck, B.head, L(look, 1, 0.1 + Math.sin(t * 0.4 + phase) * 0.06 + tilt * 0.2), rest * 0.6);
  }
  if (sip > 0.001) {
    aim(B.upperArmR, B.lowerArmR, L(-0.25, -0.4, 0.75), sip);
    aim(B.lowerArmR, B.handR, L(0.45, 0.85, 0.2), sip);
    aim(B.neck, B.head, L(0, 1, -0.15), sip * 0.6);
  }
  // --- ayaq üstə (və ya oturaraq) pozalar ---
  const mop = w.mop || 0;
  if (mop > 0.001) {
    // döşəmə silmək: gövdə bir az əyilir, iki əl şvabranın sapında, sap sağa-sola gedir
    const sw = w.sweep || 0;
    aim(B.chest || B.torso, B.neck, L(0, 1, 0.28), mop * 0.8);
    aim(B.upperArmL, B.lowerArmL, L(0.16 + sw * 0.15, -0.72, 0.62), mop);
    aim(B.upperArmR, B.lowerArmR, L(-0.16 + sw * 0.15, -0.8, 0.5), mop);
    aim(B.lowerArmL, B.handL, L(-0.25 + sw * 0.45, -0.25, 1), mop);
    aim(B.lowerArmR, B.handR, L(0.2 + sw * 0.45, -0.45, 1), mop);
    aim(B.neck, B.head, L(sw * 0.2, 1, 0.45), mop * 0.6);
  }
  const brew = w.brew || 0;
  if (brew > 0.001) {
    // piştaxtada çay/kofe hazırlayır: iki əl qabaqda, xırda hərəkətlər, baş aşağı
    const a = Math.sin(t * 3.1 + phase) * 0.12, b = Math.sin(t * 2.3 + phase * 2) * 0.12;
    aim(B.upperArmL, B.lowerArmL, L(0.2, -0.6, 0.75), brew);
    aim(B.upperArmR, B.lowerArmR, L(-0.2, -0.6, 0.75), brew);
    aim(B.lowerArmL, B.handL, L(-0.15 + a, -0.15, 1), brew);
    aim(B.lowerArmR, B.handR, L(0.15 + b, -0.1 + a, 1), brew);
    aim(B.neck, B.head, L(0, 1, 0.4), brew * 0.7);
  }
  const carry = w.carry || 0;
  if (carry > 0.001) {
    // fincan sağ əldə, qabaqda
    aim(B.upperArmR, B.lowerArmR, L(-0.18, -0.92, 0.3), carry);
    aim(B.lowerArmR, B.handR, L(0.2, 0.35, 1), carry);
  }
  const wash = w.wash || 0;
  if (wash > 0.001) {
    // lavaboda əl yuma: iki əl qabaqda aşağıda, bir-birinə sürtülür, baş aşağı
    const a = Math.sin(t * 9 + phase) * 0.14;
    aim(B.chest || B.torso, B.neck, L(0, 1, 0.22), wash * 0.7);
    aim(B.upperArmL, B.lowerArmL, L(0.12, -0.9, 0.42), wash);
    aim(B.upperArmR, B.lowerArmR, L(-0.12, -0.9, 0.42), wash);
    aim(B.lowerArmL, B.handL, L(-0.28 + a, -0.55, 1), wash);
    aim(B.lowerArmR, B.handR, L(0.28 + a, -0.55, 1), wash);
    aim(B.neck, B.head, L(0, 1, 0.5), wash * 0.7);
  }
  const pad = (w.pad || 0) * sit;
  if (pad > 0.001) {
    // oyun pultu: dirsəklər bədən yanında, ön qollar mərkəzə, əllər qarın qabağında; baş TV-yə
    const k = 6 + phase, a = Math.sin(t * k) * 0.05, b = Math.sin(t * k * 1.3 + 1.7) * 0.05, lean = Math.sin(t * 0.7 + phase) * 0.06;
    aim(B.chest || B.torso, B.neck, L(lean * 0.5, 1, 0.16 + lean), pad * 0.7);
    aim(B.upperArmL, B.lowerArmL, L(0.16, -0.85, 0.5), pad);
    aim(B.upperArmR, B.lowerArmR, L(-0.16, -0.85, 0.5), pad);
    aim(B.lowerArmL, B.handL, L(-0.55, 0.18 + a, 1), pad);
    aim(B.lowerArmR, B.handR, L(0.55, 0.18 + b, 1), pad);
    aim(B.neck, B.head, L(0, 1, 0.02), pad * 0.8);
  }
  const groan = (w.groan || 0) * sit;
  if (groan > 0.001) {
    // uduzan tərəf: əllər başda, baş aşağı
    aim(B.chest || B.torso, B.neck, L(0, 1, 0.35), groan * 0.8);
    aim(B.upperArmL, B.lowerArmL, L(0.55, 0.5, 0.6), groan);
    aim(B.upperArmR, B.lowerArmR, L(-0.55, 0.5, 0.6), groan);
    aim(B.lowerArmL, B.handL, L(-0.6, 0.75, -0.2), groan);
    aim(B.lowerArmR, B.handR, L(0.6, 0.75, -0.2), groan);
    aim(B.neck, B.head, L(0, 1, 0.55), groan * 0.8);
  }
  const cheer = w.cheer || 0;
  if (cheer > 0.001) {
    // QOL! əllər yuxarı, yumruqlar silkələnir, baş yuxarı
    const pump = Math.sin(t * 12) * 0.25;
    aim(B.chest || B.torso, B.neck, L(0, 1, -0.12), cheer * 0.7);
    aim(B.upperArmL, B.lowerArmL, L(0.6, 1, 0.12), cheer);
    aim(B.upperArmR, B.lowerArmR, L(-0.6, 1, 0.12), cheer);
    aim(B.lowerArmL, B.handL, L(0.2, 1, 0.15 + pump), cheer);
    aim(B.lowerArmR, B.handR, L(-0.2, 1, 0.15 - pump), cheer);
    aim(B.neck, B.head, L(0, 1, -0.3), cheer * 0.7);
  }
  const wave = w.wave || 0;
  if (wave > 0.001) {
    // salam: sağ qol yuxarı, ön qol sağa-sola yellənir, baş kameraya
    const sw = Math.sin(t * 11) * 0.55;
    aim(B.upperArmR, B.lowerArmR, L(-0.85, 0.62, 0.3), wave);
    aim(B.lowerArmR, B.handR, L(-0.12 + sw, 1, 0.28), wave);
    if (B.handR && B.handR.children.length) aim(B.handR, firstChildBone(B.handR), L(-0.1 + sw * 1.2, 1, 0.35), wave);
    aim(B.neck, B.head, L(0, 1, 0.1), wave * 0.8);
  }
}

function isDescendant(o, anc) {
  for (let p = o.parent; p; p = p.parent) if (p === anc) return true;
  return false;
}
