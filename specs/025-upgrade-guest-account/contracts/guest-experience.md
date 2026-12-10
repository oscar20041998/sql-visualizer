# Guest Experience Contract

## Guest indicator

- Display a subtle, persistent guest-mode indicator in the application chrome.
- Provide working Sign In and Create Account actions.
- Do not imply that guest work is saved to an account or synchronized to another device.

## Navigation and access prompts

- Keep core local SQL tools visible and usable.
- Keep account-only features discoverable with a lock indicator and a short explanation.
- On activation, show a contextual dialog with the feature name, why sign-in is required, Create Free Account, Sign In, and Continue Exploring actions.
- Do not start a protected request or show a spinner while deciding that a feature is unavailable.
- A direct visit to a locked destination shows the same explanation in place of protected content.
- For a limited feature, show current successful uses, the configured cap, and sign-in/registration actions.

## Guest-to-account transition

- Validate the existing authentication identity before replacing guest state.
- Rotate the session credential, refresh policy/navigation, and validate the return destination.
- Offer local-work transfer only when eligible work exists. Require explicit selection and confirmation; make Skip and Discard distinct actions.
- Do not clear any item until its transfer is confirmed successful.

## Localization, accessibility, and responsive behavior

- Use the existing English and Vietnamese localization dictionaries; do not hardcode guest-facing strings in components.
- Support current light/dark themes and desktop, tablet, and mobile layouts.
- All dialogs and controls must be keyboard operable, show focus, announce their purpose and restriction, and provide a usable dismissal path.
- Update existing guest disclosures and restriction copy wherever its claims conflict with the new local-inference/BYOK policy.
