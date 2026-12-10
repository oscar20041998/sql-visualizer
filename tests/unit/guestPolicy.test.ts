import { describe, expect, it } from 'vitest';
import * as capabilityPolicy from '@/lib/capabilities';
import { CAPABILITIES, getCapability } from '@/lib/capabilities';

describe('guest access policy', () => {
  it('requires authentication for protected AI while preserving authenticated access', () => {
    const capability = getCapability('sql-explainer');

    expect(
      capability && 'guestStatus' in capability ? capability.guestStatus : undefined
    ).toBe('AUTH_REQUIRED');
    expect(
      capability && 'authenticatedStatus' in capability ? capability.authenticatedStatus : undefined
    ).toBe('ALLOWED');
  });

  it('limits only SQL Before/After and deterministic SQL-to-Code to three guest uses', () => {
    const limitedFeatures = Object.values(CAPABILITIES)
      .filter((capability) => capability.guestStatus === 'LIMITED')
      .map((capability) => capability.id)
      .sort();

    expect(limitedFeatures).toEqual(['sql-before-after', 'sql-to-code']);

    for (const id of limitedFeatures) {
      const capability = getCapability(id);
      expect(
        capability && 'guestLimit' in capability ? capability.guestLimit : undefined
      ).toBe(3);
    }
  });

  it('allows the specified device-local SQL features for guests', () => {
    const allowedLocalFeatures = [
      'sql-editor',
      'sql-formatting',
      'sql-validation',
      'sql-analysis',
      'relationship-visualization',
      'cte-analysis',
      'complexity-metrics',
      'lifecycle-visualization',
      'schema-visualization',
      'local-export',
    ];

    for (const id of allowedLocalFeatures) {
      expect(getCapability(id)?.guestStatus, id).toBe('ALLOWED');
    }
  });

  it('resolves each status from the session kind without accepting a client user id', () => {
    const resolveFeatureAccess = Reflect.get(capabilityPolicy, 'resolveFeatureAccess');
    expect(resolveFeatureAccess).toBeTypeOf('function');
    if (typeof resolveFeatureAccess !== 'function') return;

    expect(resolveFeatureAccess('sql-editor', 'guest')).toBe('ALLOWED');
    expect(resolveFeatureAccess('sql-before-after', 'guest')).toBe('LIMITED');
    expect(resolveFeatureAccess('sql-explainer', 'guest')).toBe('AUTH_REQUIRED');
    expect(resolveFeatureAccess('unknown-feature', 'guest')).toBe('DENIED');
    expect(resolveFeatureAccess('sql-explainer', 'authenticated')).toBe('ALLOWED');
    expect(resolveFeatureAccess('unknown-feature', 'authenticated')).toBe('DENIED');
  });
});
