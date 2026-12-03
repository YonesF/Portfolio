/**
 * Dedicated Light-Fantasy Palette for Realm II — Aurelheim.
 * Built directly from the Aurelheim color specification:
 *   Ivory Stone #E8E3D1 · Royal Gold #D4AF58 · Sunlight #F5DDA0
 *   Sky Blue #83B8D5 · Emerald Grass #547B43 · Deep Forest #294C35
 *   Water Blue #659DB6 · Royal Burgundy #733841 · Silver Steel #A7B3BD
 *   Corrupted Crimson #A51F32 (used selectively)
 */
import { hex } from '../lib/pixmap.ts';

export const A = {
  // Deep warm charcoal-indigo outline (keeps sprites crisp against bright sunlit skies without looking muddy)
  ink: hex('#1C1A24'),
  inkSoft: hex('#343040'),

  // Ivory Stone ramp (#E8E3D1)
  ivory0: hex('#7B7463'),
  ivory1: hex('#A09884'),
  ivory2: hex('#C6BFA9'),
  ivory3: hex('#E8E3D1'),
  ivory4: hex('#F5F1E3'),
  ivory5: hex('#FFFDF6'),

  // Royal Gold ramp (#D4AF58)
  gold0: hex('#5D4416'),
  gold1: hex('#8B6924'),
  gold2: hex('#B58E38'),
  gold3: hex('#D4AF58'),
  gold4: hex('#EBD07E'),
  gold5: hex('#F5DDA0'),
  gold6: hex('#FFF5D4'),

  // Sunlight & warm haze (#F5DDA0)
  sun0: hex('#D8B56A'),
  sun1: hex('#ECCB82'),
  sun2: hex('#F5DDA0'),
  sun3: hex('#FBEBC2'),
  sun4: hex('#FFF9E8'),

  // Sky Blue ramp (#83B8D5)
  sky0: hex('#437CA6'),
  sky1: hex('#5B96BE'),
  sky2: hex('#72AACB'),
  sky3: hex('#83B8D5'),
  sky4: hex('#A2CCE2'),
  sky5: hex('#C3E0EE'),
  sky6: hex('#E1F0F6'),

  // Fluffy sunlit clouds
  cloud0: hex('#8DAEC2'),
  cloud1: hex('#B6CFE0'),
  cloud2: hex('#DAE8F0'),
  cloud3: hex('#F1F5F5'),
  cloud4: hex('#FFFDF8'),

  // Distant atmospheric mountains
  mtn0: hex('#4D7194'),
  mtn1: hex('#6489AC'),
  mtn2: hex('#81A5C4'),
  mtn3: hex('#A9C6DC'),
  mtn4: hex('#DCE9F2'),
  mtn5: hex('#F7FAFC'),

  // Emerald Grass & Deep Forest (#547B43 / #294C35)
  leaf0: hex('#1B3526'),
  leaf1: hex('#294C35'),
  leaf2: hex('#3C643C'),
  leaf3: hex('#547B43'),
  leaf4: hex('#739A4F'),
  leaf5: hex('#96BA5F'),
  leaf6: hex('#BFD679'),

  // Sunlit Soil / Cobble Earth
  earth0: hex('#463527'),
  earth1: hex('#614935'),
  earth2: hex('#806246'),
  earth3: hex('#A3815E'),

  // Water Blue ramp (#659DB6)
  water0: hex('#2F5F79'),
  water1: hex('#467C98'),
  water2: hex('#659DB6'),
  water3: hex('#8BBED3'),
  water4: hex('#BCE0EC'),
  water5: hex('#ECF8FB'),

  // Royal Burgundy ramp (#733841)
  burg0: hex('#37171D'),
  burg1: hex('#54242C'),
  burg2: hex('#733841'),
  burg3: hex('#944B56'),
  burg4: hex('#B56570'),

  // Silver Steel ramp (#A7B3BD)
  steel0: hex('#3A434E'),
  steel1: hex('#566270'),
  steel2: hex('#768492'),
  steel3: hex('#93A1AE'),
  steel4: hex('#A7B3BD'),
  steel5: hex('#CBD5DD'),
  steel6: hex('#ECF2F6'),

  // Corrupted Crimson (#A51F32 — used selectively, intensifies with revelation)
  crim0: hex('#4E0B16'),
  crim1: hex('#7B1424'),
  crim2: hex('#A51F32'),
  crim3: hex('#D43248'),
  crim4: hex('#FF5C6E'),
  crim5: hex('#FFB0B8'),

  // Flowering cherry blossoms & wildflowers
  blossom0: hex('#A24B68'),
  blossom1: hex('#CA6D8C'),
  blossom2: hex('#E695B0'),
  blossom3: hex('#F6BED1'),
  blossom4: hex('#FDE4EC'),

  // Warm Medieval Timber & Terracotta roofs
  wood0: hex('#3E281C'),
  wood1: hex('#5C3B28'),
  wood2: hex('#7E5338'),
  wood3: hex('#A1704D'),
  wood4: hex('#C1936A'),

  roof0: hex('#612A22'),
  roof1: hex('#853B2E'),
  roof2: hex('#A64E3B'),
  roof3: hex('#C4674E'),

  // Golden Wheat & Skin tones (for King Aldric)
  wheat0: hex('#9B7628'),
  wheat1: hex('#C49A3A'),
  wheat2: hex('#E2BC56'),
  wheat3: hex('#F4DA84'),

  skin0: hex('#A87B65'),
  skin1: hex('#CCA089'),
  skin2: hex('#E5BFA8'),
  skin3: hex('#F4DAC7'),

  // Lavender / Bluebell wildflowers
  lav0: hex('#6A5BA0'),
  lav1: hex('#9686C8'),
  lav2: hex('#C5BAEC'),
} as const;
