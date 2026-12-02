/**
 * Data-only migration: the migrated-in default variant used to be called
 * "Default machine". Rename it to match the app's "variant" wording. Only rows
 * with exactly that label change, so names the user chose are never touched.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = function (knex) {
  return renameLabel(knex, 'Default machine', 'Default variant');
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = function (knex) {
  return renameLabel(knex, 'Default variant', 'Default machine');
};

// Skips a row if the same exercise and gym already has a variant with the new
// label, so the unique (exercise, gym, label) rule can never be broken.
function renameLabel(knex, from, to) {
  return knex('exercise_variants as v')
    .where('v.label', from)
    .whereNotExists(function () {
      this.select(knex.raw('1'))
        .from('exercise_variants as other')
        .whereRaw('other.exercise_id = v.exercise_id')
        .whereRaw('other.gym_id = v.gym_id')
        .where('other.label', to);
    })
    .update({ label: to });
}
