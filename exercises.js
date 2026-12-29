/* Lift: muscle groups and the built-in exercise library.
   Each exercise: [id, name, primary muscle, secondary muscles, equipment]
   Within a muscle, the list runs from big compound lifts to isolation work. */
window.LIFT_MUSCLES = [
  { id: 'chest', name: 'Chest', group: 'Push' },
  { id: 'shoulders', name: 'Shoulders', group: 'Push' },
  { id: 'triceps', name: 'Triceps', group: 'Push' },
  { id: 'back', name: 'Back', group: 'Pull' },
  { id: 'traps', name: 'Traps', group: 'Pull' },
  { id: 'biceps', name: 'Biceps', group: 'Pull' },
  { id: 'forearms', name: 'Forearms', group: 'Pull' },
  { id: 'quads', name: 'Quads', group: 'Legs' },
  { id: 'hamstrings', name: 'Hamstrings', group: 'Legs' },
  { id: 'glutes', name: 'Glutes', group: 'Legs' },
  { id: 'calves', name: 'Calves', group: 'Legs' },
  { id: 'abs', name: 'Abs', group: 'Core' }
];

window.LIFT_EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'];

window.LIFT_EXERCISES = [
  // Chest
  ['bench-press', 'Bench press', 'chest', ['triceps', 'shoulders'], 'barbell'],
  ['incline-bench-press', 'Incline bench press', 'chest', ['shoulders', 'triceps'], 'barbell'],
  ['db-bench-press', 'Dumbbell bench press', 'chest', ['triceps', 'shoulders'], 'dumbbell'],
  ['incline-db-press', 'Incline dumbbell press', 'chest', ['shoulders', 'triceps'], 'dumbbell'],
  ['machine-chest-press', 'Machine chest press', 'chest', ['triceps', 'shoulders'], 'machine'],
  ['smith-incline-press', 'Smith machine incline press', 'chest', ['shoulders', 'triceps'], 'machine'],
  ['decline-bench-press', 'Decline bench press', 'chest', ['triceps'], 'barbell'],
  ['chest-dip', 'Chest dip', 'chest', ['triceps', 'shoulders'], 'bodyweight'],
  ['push-up', 'Push-up', 'chest', ['triceps', 'shoulders'], 'bodyweight'],
  ['cable-fly', 'Cable fly', 'chest', [], 'cable'],
  ['low-cable-fly', 'Low-to-high cable fly', 'chest', ['shoulders'], 'cable'],
  ['pec-deck', 'Pec deck', 'chest', [], 'machine'],
  ['db-fly', 'Dumbbell fly', 'chest', [], 'dumbbell'],

  // Shoulders
  ['overhead-press', 'Overhead press', 'shoulders', ['triceps'], 'barbell'],
  ['db-shoulder-press', 'Dumbbell shoulder press', 'shoulders', ['triceps'], 'dumbbell'],
  ['machine-shoulder-press', 'Machine shoulder press', 'shoulders', ['triceps'], 'machine'],
  ['arnold-press', 'Arnold press', 'shoulders', ['triceps'], 'dumbbell'],
  ['lateral-raise', 'Lateral raise', 'shoulders', [], 'dumbbell'],
  ['cable-lateral-raise', 'Cable lateral raise', 'shoulders', [], 'cable'],
  ['machine-lateral-raise', 'Machine lateral raise', 'shoulders', [], 'machine'],
  ['rear-delt-fly', 'Rear delt fly', 'shoulders', ['back'], 'dumbbell'],
  ['reverse-pec-deck', 'Reverse pec deck', 'shoulders', ['back'], 'machine'],
  ['face-pull', 'Face pull', 'shoulders', ['traps', 'back'], 'cable'],
  ['front-raise', 'Front raise', 'shoulders', [], 'dumbbell'],
  ['upright-row', 'Upright row', 'shoulders', ['traps'], 'barbell'],

  // Triceps
  ['close-grip-bench', 'Close-grip bench press', 'triceps', ['chest', 'shoulders'], 'barbell'],
  ['triceps-dip', 'Triceps dip', 'triceps', ['chest', 'shoulders'], 'bodyweight'],
  ['skull-crusher', 'Skull crusher', 'triceps', [], 'barbell'],
  ['triceps-pushdown', 'Triceps pushdown', 'triceps', [], 'cable'],
  ['rope-pushdown', 'Rope pushdown', 'triceps', [], 'cable'],
  ['overhead-cable-extension', 'Overhead cable extension', 'triceps', [], 'cable'],
  ['overhead-db-extension', 'Overhead dumbbell extension', 'triceps', [], 'dumbbell'],
  ['machine-triceps-extension', 'Machine triceps extension', 'triceps', [], 'machine'],
  ['triceps-kickback', 'Triceps kickback', 'triceps', [], 'dumbbell'],

  // Back
  ['deadlift', 'Deadlift', 'back', ['hamstrings', 'glutes', 'traps'], 'barbell'],
  ['pull-up', 'Pull-up', 'back', ['biceps'], 'bodyweight'],
  ['chin-up', 'Chin-up', 'back', ['biceps'], 'bodyweight'],
  ['lat-pulldown', 'Lat pulldown', 'back', ['biceps'], 'cable'],
  ['close-grip-pulldown', 'Close-grip pulldown', 'back', ['biceps'], 'cable'],
  ['barbell-row', 'Barbell row', 'back', ['biceps', 'traps'], 'barbell'],
  ['db-row', 'Dumbbell row', 'back', ['biceps'], 'dumbbell'],
  ['seated-cable-row', 'Seated cable row', 'back', ['biceps', 'traps'], 'cable'],
  ['t-bar-row', 'T-bar row', 'back', ['biceps', 'traps'], 'barbell'],
  ['chest-supported-row', 'Chest-supported row', 'back', ['biceps', 'traps'], 'machine'],
  ['machine-row', 'Machine row', 'back', ['biceps'], 'machine'],
  ['straight-arm-pulldown', 'Straight-arm pulldown', 'back', [], 'cable'],
  ['pullover', 'Dumbbell pullover', 'back', ['chest'], 'dumbbell'],
  ['back-extension', 'Back extension', 'back', ['glutes', 'hamstrings'], 'bodyweight'],
  ['rack-pull', 'Rack pull', 'back', ['traps', 'glutes'], 'barbell'],

  // Traps
  ['barbell-shrug', 'Barbell shrug', 'traps', ['forearms'], 'barbell'],
  ['db-shrug', 'Dumbbell shrug', 'traps', ['forearms'], 'dumbbell'],
  ['machine-shrug', 'Machine shrug', 'traps', [], 'machine'],
  ['farmers-carry', "Farmer's carry", 'traps', ['forearms'], 'dumbbell'],

  // Biceps
  ['barbell-curl', 'Barbell curl', 'biceps', ['forearms'], 'barbell'],
  ['ez-bar-curl', 'EZ-bar curl', 'biceps', ['forearms'], 'barbell'],
  ['db-curl', 'Dumbbell curl', 'biceps', ['forearms'], 'dumbbell'],
  ['incline-db-curl', 'Incline dumbbell curl', 'biceps', [], 'dumbbell'],
  ['hammer-curl', 'Hammer curl', 'biceps', ['forearms'], 'dumbbell'],
  ['preacher-curl', 'Preacher curl', 'biceps', [], 'machine'],
  ['cable-curl', 'Cable curl', 'biceps', [], 'cable'],
  ['bayesian-curl', 'Bayesian cable curl', 'biceps', [], 'cable'],
  ['machine-curl', 'Machine curl', 'biceps', [], 'machine'],
  ['concentration-curl', 'Concentration curl', 'biceps', [], 'dumbbell'],

  // Forearms
  ['wrist-curl', 'Wrist curl', 'forearms', [], 'dumbbell'],
  ['reverse-wrist-curl', 'Reverse wrist curl', 'forearms', [], 'dumbbell'],
  ['reverse-curl', 'Reverse curl', 'forearms', ['biceps'], 'barbell'],
  ['dead-hang', 'Dead hang', 'forearms', [], 'bodyweight'],

  // Quads
  ['back-squat', 'Back squat', 'quads', ['glutes', 'hamstrings'], 'barbell'],
  ['front-squat', 'Front squat', 'quads', ['glutes'], 'barbell'],
  ['leg-press', 'Leg press', 'quads', ['glutes'], 'machine'],
  ['hack-squat', 'Hack squat', 'quads', ['glutes'], 'machine'],
  ['smith-squat', 'Smith machine squat', 'quads', ['glutes'], 'machine'],
  ['bulgarian-split-squat', 'Bulgarian split squat', 'quads', ['glutes'], 'dumbbell'],
  ['walking-lunge', 'Walking lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell'],
  ['goblet-squat', 'Goblet squat', 'quads', ['glutes'], 'dumbbell'],
  ['leg-extension', 'Leg extension', 'quads', [], 'machine'],
  ['step-up', 'Step-up', 'quads', ['glutes'], 'dumbbell'],

  // Hamstrings
  ['romanian-deadlift', 'Romanian deadlift', 'hamstrings', ['glutes', 'back'], 'barbell'],
  ['db-romanian-deadlift', 'Dumbbell Romanian deadlift', 'hamstrings', ['glutes', 'back'], 'dumbbell'],
  ['stiff-leg-deadlift', 'Stiff-leg deadlift', 'hamstrings', ['glutes', 'back'], 'barbell'],
  ['good-morning', 'Good morning', 'hamstrings', ['glutes', 'back'], 'barbell'],
  ['seated-leg-curl', 'Seated leg curl', 'hamstrings', [], 'machine'],
  ['lying-leg-curl', 'Lying leg curl', 'hamstrings', [], 'machine'],
  ['nordic-curl', 'Nordic curl', 'hamstrings', [], 'bodyweight'],

  // Glutes
  ['hip-thrust', 'Hip thrust', 'glutes', ['hamstrings'], 'barbell'],
  ['sumo-deadlift', 'Sumo deadlift', 'glutes', ['hamstrings', 'quads', 'back'], 'barbell'],
  ['glute-bridge', 'Glute bridge', 'glutes', ['hamstrings'], 'barbell'],
  ['machine-hip-thrust', 'Machine hip thrust', 'glutes', ['hamstrings'], 'machine'],
  ['cable-kickback', 'Cable kickback', 'glutes', [], 'cable'],
  ['hip-abduction', 'Hip abduction', 'glutes', [], 'machine'],
  ['cable-pull-through', 'Cable pull-through', 'glutes', ['hamstrings'], 'cable'],

  // Calves
  ['standing-calf-raise', 'Standing calf raise', 'calves', [], 'machine'],
  ['seated-calf-raise', 'Seated calf raise', 'calves', [], 'machine'],
  ['leg-press-calf-raise', 'Leg press calf raise', 'calves', [], 'machine'],
  ['single-leg-calf-raise', 'Single-leg calf raise', 'calves', [], 'dumbbell'],

  // Abs
  ['hanging-leg-raise', 'Hanging leg raise', 'abs', [], 'bodyweight'],
  ['cable-crunch', 'Cable crunch', 'abs', [], 'cable'],
  ['machine-crunch', 'Machine crunch', 'abs', [], 'machine'],
  ['ab-wheel', 'Ab wheel rollout', 'abs', [], 'bodyweight'],
  ['crunch', 'Crunch', 'abs', [], 'bodyweight'],
  ['lying-leg-raise', 'Lying leg raise', 'abs', [], 'bodyweight'],
  ['russian-twist', 'Russian twist', 'abs', [], 'bodyweight'],
  ['plank', 'Plank', 'abs', [], 'bodyweight']
];
