import { describe, expect, it } from 'vitest';
import { toolCoach } from '../../src/app/components/toolCoach';

describe('toolCoach', () => {
  it('first asks for the tool, pointing at its button', () => {
    expect(toolCoach('chisel', 'saw', false, false)).toMatchObject({ pointAt: 'chisel', text: expect.stringContaining('New tool: Chisel') });
  });

  it('then says what to do with it, no longer pointing at the switch', () => {
    const jig = toolCoach('jigsaw', 'jigsaw', false, false);
    expect(jig?.text).toMatch(/path across/);
    expect(jig?.pointAt).toBeUndefined();
    expect(toolCoach('chisel', 'chisel', false, false)?.text).toMatch(/edge/);
  });

  it('glue changes its prompt once a first piece is selected', () => {
    expect(toolCoach('glue', 'glue', false, false)?.text).toMatch(/Tap a piece, then/);
    expect(toolCoach('glue', 'glue', false, true)?.text).toMatch(/Now tap/);
  });

  it('goes away for good once the tool has been used', () => {
    for (const t of ['jigsaw', 'chisel', 'glue'] as const) {
      expect(toolCoach(t, 'saw', true, false)).toBeNull();
      expect(toolCoach(t, t, true, true)).toBeNull();
    }
  });
});
