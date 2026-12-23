/**
 * Shared APSYNTRA CRM password length policy.
 * Keep the UI, recovery flow and signed-in account client aligned.
 */
export const PASSWORD_MIN_LENGTH=6;
export const PASSWORD_MAX_LENGTH=72;

export function validatePassword(value){
 const password=String(value??'');
 if(password.length<PASSWORD_MIN_LENGTH||password.length>PASSWORD_MAX_LENGTH)
  return 'Use a password between 6 and 72 characters.';
 if(!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))
  return 'Include at least one letter and one number.';
 return '';
}
