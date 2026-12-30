/* Lift: the focus areas and the built-in exercise list.

   Focus areas come from Bulk Focus 2017. Each one has a priority score (0 to 100),
   the same scale as the ranking in that document. The score sets how often an area is
   cued and how many weekly sets it gets. Every score can be changed in the app.

   Area fields:
     va    default priority score
     ref   the physique that area is modelled on
     rest  days before the area is fully ready again
     reps  default rep range
     cue   one line to keep in mind while training it (from Aesthetic Analysis) */
window.LIFT_REGIONS = [
  { id: 'forearm', name: 'Forearm' },
  { id: 'delt', name: 'Delts' },
  { id: 'abs', name: 'Abs' },
  { id: 'neck', name: 'Neck and traps', short: 'Neck' },
  { id: 'arm', name: 'Arm' },
  { id: 'chest', name: 'Chest' },
  { id: 'back', name: 'Back' },
  { id: 'hip', name: 'Hip' },
  { id: 'thigh', name: 'Thigh' },
  { id: 'leg', name: 'Lower leg' },
  { id: 'athletic', name: 'Athletic' }
];

window.LIFT_MUSCLES = [
  { id: 'brachioradialis', name: 'Brachioradialis', region: 'forearm', va: 100, ref: 'Heath', rest: 2, reps: [10, 15],
    cue: 'Radial deviation with pronation and supination. Lead-pipe forearm that flows into the arm.' },
  { id: 'wrist-flexors', name: 'Wrist flexors', sub: 'and pronators', region: 'forearm', va: 10, ref: 'Hercules', rest: 2, reps: [10, 15],
    cue: 'Thick on the wrist side. Full flexion, then pronate.' },

  { id: 'rear-delt', name: 'Posterior delt', region: 'delt', va: 90, ref: 'Dillet', rest: 2, reps: [10, 15],
    cue: 'Full stretch, full contraction. A great rear delt is 80% of the look.' },
  { id: 'front-delt', name: 'Anterior delt', region: 'delt', va: 70, ref: 'LeBron', rest: 3, reps: [8, 12],
    cue: 'Train it stretched for the lower fibres. Shoulder-pad delts, bigger than the biceps.' },
  { id: 'side-delt', name: 'Lateral delt', region: 'delt', va: 70, ref: 'LeBron', rest: 2, reps: [10, 15],
    cue: 'Capped and wide. Delts bigger than biceps.' },

  { id: 'serratus', name: 'Serratus', region: 'abs', va: 80, ref: 'Hadley', rest: 2, reps: [10, 15],
    cue: 'Stretched and heavy. Thick serratus, small obliques.' },
  { id: 'lower-abs', name: 'Lower abs', region: 'abs', va: 50, ref: 'Ogus', rest: 2, reps: [10, 15],
    cue: 'Long range, curl the hips up. Flat and wide.' },
  { id: 'rectus', name: 'Rectus', region: 'abs', va: 8, rest: 2, reps: [10, 15],
    cue: 'Flat and broad, never blocky. No direct oblique work.' },

  { id: 'neck', name: 'Neck', region: 'neck', va: 40, rest: 2, reps: [12, 20],
    cue: 'Slow and controlled through the whole range.' },
  { id: 'traps', name: 'Traps', region: 'neck', va: 8, rest: 3, reps: [8, 12],
    cue: 'Wide traps and a strong clavicle line.' },

  { id: 'brachialis', name: 'Brachialis', region: 'arm', va: 8, rest: 3, reps: [8, 12],
    cue: 'It should run high into the medial arm. Hammer and pronated grips.' },
  { id: 'medial-arm', name: 'Medial arm', sub: 'medial triceps', region: 'arm', va: 8, rest: 3, reps: [10, 15],
    cue: 'Fill the inner arm so the arm flows. Full lockout.' },
  { id: 'biceps', name: 'Biceps', region: 'arm', va: 0, rest: 3, reps: [8, 12],
    cue: 'Keep them in proportion. Delts stay bigger than biceps.' },
  { id: 'triceps', name: 'Triceps', region: 'arm', va: 0, rest: 3, reps: [8, 12],
    cue: 'Lateral head showing from the side.' },

  { id: 'upper-chest', name: 'Upper chest', region: 'chest', va: 0, rest: 3, reps: [8, 12],
    cue: 'Upper clavicle line and a clean pec to delt separation.' },
  { id: 'chest', name: 'Chest', region: 'chest', va: 8, rest: 3, reps: [8, 12],
    cue: 'Flat and wide. Complete stretch on every edge. Do not over-thicken.' },

  { id: 'mid-back', name: 'Middle back', sub: 'mid and lower traps', region: 'back', va: 35, rest: 3, reps: [8, 12],
    cue: 'Pull the shoulders back. This fixes forward rotation.' },
  { id: 'lats', name: 'Lats', region: 'back', va: 0, rest: 3, reps: [8, 12],
    cue: 'Keep them in proportion with the delts.' },

  { id: 'glutes', name: 'Glutes', region: 'hip', va: 30, rest: 3, reps: [8, 12],
    cue: 'Full hip extension, hold the top.' },
  { id: 'side-glutes', name: 'Side glutes', region: 'hip', va: 8, rest: 2, reps: [10, 15],
    cue: 'Lead with the heel, keep the pelvis level.' },
  { id: 'hip-flexors', name: 'Anterior hips', region: 'hip', va: 8, rest: 2, reps: [10, 15],
    cue: 'Drive the knee up without leaning back.' },

  { id: 'vmo', name: 'Vastus medialis', region: 'thigh', va: 30, rest: 3, reps: [10, 15],
    cue: 'Slow eccentrics and a hard lockout.' },
  { id: 'sartorius', name: 'Sartorius', region: 'thigh', va: 5, rest: 2, reps: [10, 15],
    cue: 'Flex the hip and turn the knee out together.' },
  { id: 'quads', name: 'Quads', region: 'thigh', va: 0, rest: 3, reps: [8, 12],
    cue: 'Muscular but lean. Do not overbuild the outer sweep.' },
  { id: 'hamstrings', name: 'Hamstrings', region: 'thigh', va: 0, rest: 3, reps: [8, 12],
    cue: 'Long stretch at the bottom.' },

  { id: 'calves', name: 'Calves', region: 'leg', va: 60, ref: 'Kai', rest: 2, reps: [10, 15],
    cue: 'Pause in the stretch, pause at the top.' },

  { id: 'sprint', name: 'Sprint and plyo', region: 'athletic', va: 20, rest: 3, reps: [4, 8],
    cue: 'Lower-body function comes first. Quality over fatigue.' },
  { id: 'balance', name: 'Balance and agility', region: 'athletic', va: 20, rest: 2, reps: [6, 10],
    cue: 'Lower-body function comes first.' },
  { id: 'boxing', name: 'Boxing', region: 'athletic', va: 0, rest: 2, reps: [8, 12],
    cue: 'Specific speed. Snap every hit.' },
  { id: 'conditioning', name: 'Conditioning', region: 'athletic', va: 0, rest: 2, reps: [8, 12],
    cue: 'Steady quality work.' }
];

// The first version of Lift used broader muscle names. They map onto the new areas.
window.LIFT_ALIAS = { shoulders: 'side-delt', back: 'lats', forearms: 'wrist-flexors', abs: 'rectus' };

window.LIFT_EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'band', 'bodyweight', 'other'];

/* Each exercise: [id, name, main area, areas that assist, equipment, extras]
   Extras: mine (from Exercises 2018), star (rated 10 there), link (demo video).
   Within an area the order is the order they are suggested in before there is any history. */
const Y = 'https://www.youtube.com/watch?v=';
window.LIFT_EXERCISES = [
  // Brachioradialis
  ['db-radial-flexion', 'Seated dumbbell radial flexion', 'brachioradialis', [], 'dumbbell', { mine: 1 }],
  ['rope-hammer-curl', 'Rope hammer curl, standing far', 'brachioradialis', ['brachialis', 'biceps'], 'cable', { mine: 1, link: Y + 'muHgbVgF2Js&t=120s' }],
  ['zottman-curl', 'Zottman curl, thumbs same side', 'brachioradialis', ['biceps', 'brachialis'], 'dumbbell', { mine: 1, link: Y + 'eKKXQkTdKNo' }],
  ['reverse-curl', 'Reverse curl', 'brachioradialis', ['brachialis', 'biceps'], 'barbell'],
  ['hammer-curl', 'Hammer curl', 'brachioradialis', ['brachialis', 'biceps'], 'dumbbell'],
  ['band-radial-flexion', 'Band radial flexion and stretch', 'brachioradialis', [], 'band', { mine: 1 }],
  ['radial-flexion-90', 'Radial flexion, arm at 90°', 'brachioradialis', [], 'other', { mine: 1 }],
  ['radial-flexion-160', 'Radial flexion, arm at 160°', 'brachioradialis', [], 'other', { mine: 1 }],
  ['ring-forearm-rotation', 'Ring forearm external rotation', 'brachioradialis', [], 'other', { mine: 1 }],
  ['cable-reverse-curl', 'Cable reverse curl', 'brachioradialis', ['brachialis'], 'cable'],
  ['reverse-wrist-curl', 'Reverse wrist curl', 'brachioradialis', [], 'dumbbell'],

  // Wrist flexors and pronators
  ['cable-wrist-flexion', 'Standing cable wrist flexion', 'wrist-flexors', [], 'cable', { mine: 1 }],
  ['wrist-curl', 'Wrist curl', 'wrist-flexors', [], 'dumbbell'],
  ['db-pronation', 'Dumbbell pronation', 'wrist-flexors', [], 'dumbbell'],
  ['behind-back-wrist-curl', 'Behind-the-back wrist curl', 'wrist-flexors', [], 'barbell'],
  ['wrist-roller', 'Wrist roller', 'wrist-flexors', ['brachioradialis'], 'other'],
  ['dead-hang', 'Dead hang', 'wrist-flexors', [], 'bodyweight'],

  // Posterior delt
  ['reverse-cable-crossover', 'Reverse cable crossover', 'rear-delt', [], 'cable', { mine: 1, link: Y + 'cExP8S1_rE8' }],
  ['rear-delt-elbow-machine', 'Rear delt machine, elbows leading', 'rear-delt', [], 'machine', { mine: 1, star: 1, link: Y + 'Xu3qaIl2j5o&t=195s' }],
  ['cable-underhand-row', 'Cable underhand row', 'rear-delt', ['mid-back', 'biceps'], 'cable', { mine: 1, star: 1, link: Y + 'cKkLDscxrO4' }],
  ['band-face-pull', 'Band face pull', 'rear-delt', ['mid-back'], 'band', { mine: 1, star: 1 }],
  ['bent-over-rear-row', 'Bent-over row, elbows wide', 'rear-delt', ['mid-back', 'lats'], 'barbell', { mine: 1, star: 1, link: Y + 'vT2GjY_Umpw' }],
  ['db-arm-wrestle-rotation', 'Dumbbell hyper-internal rotation', 'rear-delt', [], 'dumbbell', { mine: 1, star: 1, link: 'http://www.exrx.net/Stretches/DeltoidLateral/SideDelt.html' }],
  ['prone-db-kickback', '45° prone dumbbell kickbacks', 'rear-delt', [], 'dumbbell', { mine: 1 }],
  ['reverse-pec-deck', 'Reverse pec deck', 'rear-delt', ['mid-back'], 'machine'],
  ['face-pull', 'Face pull', 'rear-delt', ['mid-back', 'traps'], 'cable'],
  ['rear-delt-fly', 'Rear delt fly', 'rear-delt', ['mid-back'], 'dumbbell'],

  // Anterior delt
  ['db-uppercut', 'Leaning dumbbell uppercuts', 'front-delt', [], 'dumbbell', { mine: 1, star: 1 }],
  ['incline-db-press', 'Incline dumbbell press', 'front-delt', ['upper-chest', 'triceps'], 'dumbbell', { mine: 1 }],
  ['cable-front-raise-behind', 'Cable front raise from behind', 'front-delt', [], 'cable'],
  ['overhead-press', 'Overhead press', 'front-delt', ['side-delt', 'triceps'], 'barbell'],
  ['db-shoulder-press', 'Dumbbell shoulder press', 'front-delt', ['side-delt', 'triceps'], 'dumbbell'],
  ['machine-shoulder-press', 'Machine shoulder press', 'front-delt', ['side-delt', 'triceps'], 'machine'],
  ['arnold-press', 'Arnold press', 'front-delt', ['side-delt', 'triceps'], 'dumbbell'],
  ['incline-front-raise', 'Incline dumbbell front raise', 'front-delt', [], 'dumbbell'],
  ['front-raise', 'Front raise', 'front-delt', [], 'dumbbell'],

  // Lateral delt
  ['cable-lateral-raise', 'Cable lateral raise', 'side-delt', [], 'cable'],
  ['lateral-raise', 'Lateral raise', 'side-delt', [], 'dumbbell'],
  ['machine-lateral-raise', 'Machine lateral raise', 'side-delt', [], 'machine'],
  ['lean-away-lateral-raise', 'Lean-away cable lateral raise', 'side-delt', [], 'cable'],
  ['upright-row', 'Upright row', 'side-delt', ['traps'], 'barbell'],

  // Serratus
  ['cable-statue-of-liberty', 'Cable statue of liberty', 'serratus', [], 'cable', { mine: 1, star: 1 }],
  ['dip-machine-serratus-stretch', 'Dip machine serratus weighted stretch', 'serratus', [], 'machine', { mine: 1 }],
  ['straight-arm-dip', 'Straight-arm dips', 'serratus', [], 'bodyweight', { mine: 1 }],
  ['decline-db-punch-plus', 'Decline dumbbell punch plus', 'serratus', [], 'dumbbell', { mine: 1 }],
  ['band-standing-dip', 'Band standing dips', 'serratus', [], 'band', { mine: 1 }],
  ['turkish-get-up', 'Turkish get-up', 'serratus', ['conditioning'], 'other', { mine: 1 }],
  ['cable-serratus-punch', 'Cable serratus punch', 'serratus', [], 'cable'],
  ['push-up-plus', 'Push-up plus', 'serratus', ['chest'], 'bodyweight'],

  // Lower abs
  ['hanging-leg-raise', 'Hanging leg raise', 'lower-abs', ['hip-flexors'], 'bodyweight', { mine: 1 }],
  ['incline-leg-lift', 'Incline hyperextended leg lifts', 'lower-abs', ['hip-flexors'], 'other', { mine: 1 }],
  ['reverse-crunch', 'Reverse crunch', 'lower-abs', [], 'bodyweight'],
  ['captains-chair-raise', "Captain's chair knee raise", 'lower-abs', ['hip-flexors'], 'bodyweight'],
  ['lying-leg-raise', 'Lying leg raise', 'lower-abs', ['hip-flexors'], 'bodyweight'],

  // Rectus
  ['cable-crunch', 'Cable crunch', 'rectus', [], 'cable'],
  ['ab-wheel', 'Ab wheel rollout', 'rectus', ['serratus'], 'bodyweight'],
  ['machine-crunch', 'Machine crunch', 'rectus', [], 'machine'],
  ['crunch', 'Crunch', 'rectus', [], 'bodyweight'],
  ['plank', 'Plank', 'rectus', [], 'bodyweight'],
  ['russian-twist', 'Russian twist', 'rectus', [], 'bodyweight'],

  // Neck
  ['neck-extension', 'Plate neck extension', 'neck', [], 'other'],
  ['neck-curl', 'Plate neck curl', 'neck', [], 'other'],
  ['neck-side-flexion', 'Side neck flexion', 'neck', [], 'other'],
  ['neck-harness', 'Neck harness extension', 'neck', [], 'other'],
  ['neck-machine', 'Four-way neck machine', 'neck', [], 'machine'],

  // Traps
  ['db-shrug', 'Dumbbell shrug', 'traps', ['wrist-flexors'], 'dumbbell'],
  ['barbell-shrug', 'Barbell shrug', 'traps', ['wrist-flexors'], 'barbell'],
  ['machine-shrug', 'Machine shrug', 'traps', [], 'machine'],
  ['farmers-carry', "Farmer's carry", 'traps', ['wrist-flexors'], 'dumbbell'],
  ['rack-pull', 'Rack pull', 'traps', ['mid-back', 'glutes'], 'barbell'],

  // Brachialis
  ['heath-hammer-curl', 'Phil Heath hammer curls', 'brachialis', ['brachioradialis', 'biceps'], 'dumbbell', { mine: 1, link: Y + 'AIoz8t2-KoI&t=27s' }],
  ['cross-body-hammer-curl', 'Cross-body hammer curl', 'brachialis', ['brachioradialis', 'biceps'], 'dumbbell'],
  ['preacher-hammer-curl', 'Preacher hammer curl', 'brachialis', ['brachioradialis'], 'dumbbell'],
  ['incline-hammer-curl', 'Incline hammer curl', 'brachialis', ['brachioradialis', 'biceps'], 'dumbbell'],

  // Medial arm
  ['cable-hammer-extension', 'Standing cable hammer extension', 'medial-arm', ['triceps'], 'cable', { mine: 1 }],
  ['reverse-grip-pushdown', 'Reverse-grip pushdown', 'medial-arm', ['triceps'], 'cable'],
  ['cross-body-cable-extension', 'Cross-body cable extension', 'medial-arm', ['triceps'], 'cable'],

  // Biceps
  ['incline-db-curl', 'Incline dumbbell curl', 'biceps', [], 'dumbbell'],
  ['bayesian-curl', 'Bayesian cable curl', 'biceps', [], 'cable'],
  ['ez-bar-curl', 'EZ-bar curl', 'biceps', ['brachialis'], 'barbell'],
  ['barbell-curl', 'Barbell curl', 'biceps', ['brachialis'], 'barbell'],
  ['db-curl', 'Dumbbell curl', 'biceps', ['brachialis'], 'dumbbell'],
  ['preacher-curl', 'Preacher curl', 'biceps', [], 'machine'],
  ['cable-curl', 'Cable curl', 'biceps', [], 'cable'],
  ['machine-curl', 'Machine curl', 'biceps', [], 'machine'],
  ['concentration-curl', 'Concentration curl', 'biceps', [], 'dumbbell'],

  // Triceps
  ['overhead-cable-extension', 'Overhead cable extension', 'triceps', ['medial-arm'], 'cable'],
  ['rope-pushdown', 'Rope pushdown', 'triceps', ['medial-arm'], 'cable'],
  ['triceps-pushdown', 'Triceps pushdown', 'triceps', ['medial-arm'], 'cable'],
  ['skull-crusher', 'Skull crusher', 'triceps', [], 'barbell'],
  ['close-grip-bench', 'Close-grip bench press', 'triceps', ['chest', 'front-delt'], 'barbell'],
  ['triceps-dip', 'Triceps dip', 'triceps', ['chest', 'front-delt'], 'bodyweight'],
  ['overhead-db-extension', 'Overhead dumbbell extension', 'triceps', [], 'dumbbell'],
  ['machine-triceps-extension', 'Machine triceps extension', 'triceps', [], 'machine'],
  ['triceps-kickback', 'Triceps kickback', 'triceps', [], 'dumbbell'],

  // Upper chest
  ['incline-bench-press', 'Incline bench press', 'upper-chest', ['front-delt', 'triceps'], 'barbell'],
  ['low-cable-fly', 'Low-to-high cable fly', 'upper-chest', ['front-delt'], 'cable'],
  ['smith-incline-press', 'Smith machine incline press', 'upper-chest', ['front-delt', 'triceps'], 'machine'],

  // Chest
  ['cable-fly', 'Cable fly', 'chest', [], 'cable'],
  ['db-bench-press', 'Dumbbell bench press', 'chest', ['triceps', 'front-delt'], 'dumbbell'],
  ['bench-press', 'Bench press', 'chest', ['triceps', 'front-delt'], 'barbell'],
  ['db-fly', 'Dumbbell fly', 'chest', [], 'dumbbell'],
  ['pec-deck', 'Pec deck', 'chest', [], 'machine'],
  ['machine-chest-press', 'Machine chest press', 'chest', ['triceps', 'front-delt'], 'machine'],
  ['chest-dip', 'Chest dip', 'chest', ['triceps', 'front-delt'], 'bodyweight'],
  ['decline-bench-press', 'Decline bench press', 'chest', ['triceps'], 'barbell'],
  ['push-up', 'Push-up', 'chest', ['triceps', 'front-delt'], 'bodyweight'],

  // Middle back
  ['overhead-punch-45', 'Pronated dumbbell 45° overhead punch', 'mid-back', ['serratus'], 'dumbbell', { mine: 1, star: 1 }],
  ['chest-supported-row', 'Chest-supported row', 'mid-back', ['lats', 'rear-delt', 'biceps'], 'machine'],
  ['door-external-rotation', 'Standing door external rotation', 'mid-back', ['rear-delt'], 'other', { mine: 1 }],
  ['seated-cable-row', 'Seated cable row', 'mid-back', ['lats', 'rear-delt', 'biceps'], 'cable'],
  ['prone-y-raise', 'Prone Y raise', 'mid-back', ['rear-delt'], 'dumbbell'],
  ['t-bar-row', 'T-bar row', 'mid-back', ['lats', 'rear-delt', 'biceps'], 'barbell'],
  ['machine-row', 'Machine row', 'mid-back', ['lats', 'biceps'], 'machine'],

  // Lats
  ['lat-pulldown', 'Lat pulldown', 'lats', ['biceps'], 'cable'],
  ['pull-up', 'Pull-up', 'lats', ['biceps', 'mid-back'], 'bodyweight'],
  ['chin-up', 'Chin-up', 'lats', ['biceps'], 'bodyweight'],
  ['db-row', 'Dumbbell row', 'lats', ['mid-back', 'biceps'], 'dumbbell'],
  ['barbell-row', 'Barbell row', 'lats', ['mid-back', 'rear-delt', 'biceps'], 'barbell'],
  ['close-grip-pulldown', 'Close-grip pulldown', 'lats', ['biceps'], 'cable'],
  ['straight-arm-pulldown', 'Straight-arm pulldown', 'lats', [], 'cable'],
  ['pullover', 'Dumbbell pullover', 'lats', ['serratus', 'chest'], 'dumbbell'],

  // Glutes
  ['band-single-leg-hip-thrust', 'Band single-leg hip thrust', 'glutes', ['hamstrings'], 'band', { mine: 1 }],
  ['hip-thrust', 'Hip thrust', 'glutes', ['hamstrings'], 'barbell'],
  ['machine-hip-thrust', 'Machine hip thrust', 'glutes', ['hamstrings'], 'machine'],
  ['cable-kickback', 'Cable kickback', 'glutes', [], 'cable'],
  ['glute-bridge', 'Glute bridge', 'glutes', ['hamstrings'], 'barbell'],
  ['cable-pull-through', 'Cable pull-through', 'glutes', ['hamstrings'], 'cable'],
  ['sumo-deadlift', 'Sumo deadlift', 'glutes', ['hamstrings', 'quads', 'mid-back'], 'barbell'],
  ['back-extension', 'Back extension', 'glutes', ['hamstrings'], 'bodyweight'],

  // Side glutes
  ['hip-abduction', 'Hip abduction', 'side-glutes', [], 'machine'],
  ['cable-hip-abduction', 'Cable hip abduction', 'side-glutes', [], 'cable'],
  ['side-lying-hip-raise', 'Side-lying hip raise', 'side-glutes', [], 'bodyweight'],
  ['banded-lateral-walk', 'Banded lateral walk', 'side-glutes', [], 'band'],

  // Anterior hips
  ['cable-hip-flexion', 'Standing cable hip flexion', 'hip-flexors', ['sartorius'], 'cable'],
  ['hanging-knee-raise', 'Hanging knee raise', 'hip-flexors', ['lower-abs'], 'bodyweight'],
  ['psoas-march', 'Banded psoas march', 'hip-flexors', [], 'band'],

  // Vastus medialis
  ['single-leg-extension-eccentric', 'Single-leg extension, slow eccentric', 'vmo', ['quads'], 'machine', { mine: 1 }],
  ['cyclist-squat', 'Heel-elevated goblet squat', 'vmo', ['quads', 'glutes'], 'dumbbell'],
  ['poliquin-step-up', 'Poliquin step-up', 'vmo', ['quads'], 'dumbbell'],
  ['terminal-knee-extension', 'Band terminal knee extension', 'vmo', [], 'band'],
  ['sissy-squat', 'Sissy squat', 'vmo', ['quads'], 'bodyweight'],

  // Sartorius
  ['cable-hacky-sack', 'Cable hacky-sack raise', 'sartorius', ['hip-flexors'], 'cable'],
  ['figure-4-raise', 'Banded figure-4 knee raise', 'sartorius', ['hip-flexors'], 'band'],

  // Quads
  ['bulgarian-split-squat', 'Bulgarian split squat', 'quads', ['glutes', 'vmo'], 'dumbbell', { mine: 1 }],
  ['hack-squat', 'Hack squat', 'quads', ['glutes', 'vmo'], 'machine'],
  ['leg-press', 'Leg press', 'quads', ['glutes'], 'machine'],
  ['back-squat', 'Back squat', 'quads', ['glutes', 'hamstrings'], 'barbell'],
  ['front-squat', 'Front squat', 'quads', ['glutes', 'vmo'], 'barbell'],
  ['leg-extension', 'Leg extension', 'quads', ['vmo'], 'machine'],
  ['smith-squat', 'Smith machine squat', 'quads', ['glutes'], 'machine'],
  ['walking-lunge', 'Walking lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell'],
  ['goblet-squat', 'Goblet squat', 'quads', ['glutes'], 'dumbbell'],
  ['step-up', 'Step-up', 'quads', ['glutes'], 'dumbbell'],

  // Hamstrings
  ['romanian-deadlift', 'Romanian deadlift', 'hamstrings', ['glutes'], 'barbell'],
  ['seated-leg-curl', 'Seated leg curl', 'hamstrings', [], 'machine'],
  ['db-romanian-deadlift', 'Dumbbell Romanian deadlift', 'hamstrings', ['glutes'], 'dumbbell'],
  ['lying-leg-curl', 'Lying leg curl', 'hamstrings', [], 'machine'],
  ['deadlift', 'Deadlift', 'hamstrings', ['glutes', 'mid-back', 'traps'], 'barbell'],
  ['stiff-leg-deadlift', 'Stiff-leg deadlift', 'hamstrings', ['glutes'], 'barbell'],
  ['good-morning', 'Good morning', 'hamstrings', ['glutes'], 'barbell'],
  ['nordic-curl', 'Nordic curl', 'hamstrings', [], 'bodyweight'],

  // Calves
  ['hip-bent-calf-raise', 'Hip-bent one-leg calf raise', 'calves', [], 'other', { mine: 1 }],
  ['single-leg-calf-raise', 'Single-leg calf raise', 'calves', [], 'dumbbell', { mine: 1 }],
  ['standing-calf-raise', 'Standing calf raise', 'calves', [], 'machine'],
  ['seated-calf-raise', 'Seated calf raise', 'calves', [], 'machine'],
  ['leg-press-calf-raise', 'Leg press calf raise', 'calves', [], 'machine'],

  // Sprint and plyo
  ['hill-sprints', 'Hill sprints', 'sprint', ['glutes', 'calves'], 'bodyweight', { mine: 1, star: 1 }],
  ['sprints', 'Sprints', 'sprint', ['glutes', 'hamstrings'], 'bodyweight', { mine: 1 }],
  ['plyometrics', 'Plyometrics', 'sprint', ['calves'], 'bodyweight', { mine: 1 }],
  ['band-lateral-hops', 'Band McGregor lateral hops', 'sprint', ['side-glutes'], 'band', { mine: 1 }],

  // Balance and agility
  ['sand-lateral', 'Sand lateral movements', 'balance', [], 'bodyweight', { mine: 1 }],
  ['sand-agility', 'Sand agility drills', 'balance', [], 'bodyweight', { mine: 1 }],

  // Boxing
  ['band-bag-hits', 'Band bag hits', 'boxing', ['serratus'], 'band', { mine: 1, star: 1 }],
  ['db-ball-hits', 'Dumbbell exercise-ball hits', 'boxing', ['serratus'], 'dumbbell', { mine: 1, star: 1 }],
  ['band-anchored-punch', 'Band punches, anchored both ends', 'boxing', ['serratus'], 'band', { mine: 1 }],
  ['punching', 'Punching', 'boxing', [], 'bodyweight', { mine: 1 }],

  // Conditioning
  ['band-crucifix', 'Band crucifix', 'conditioning', ['side-delt'], 'band', { mine: 1, star: 1 }],
  ['weighted-stretching', 'Weighted stretching', 'conditioning', [], 'other', { mine: 1 }]
];
