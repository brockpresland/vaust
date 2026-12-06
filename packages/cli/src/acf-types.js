export function generateAcfTypes(document) {
  const acf = document?.schema?.properties?.acf;
  if (!acf?.properties || typeof acf.properties !== 'object' || Array.isArray(acf.properties)) {
    throw new TypeError('Expected an ACF schema from WordPress REST OPTIONS. Enable Show in REST API for the field group.');
  }

  const fields = Object.entries(acf.properties)
    .filter(([, field]) => [field?.type].flat().includes('string'))
    .sort(([left], [right]) => left.localeCompare(right, 'en'));
  const lines = fields.map(([name]) => `  ${JSON.stringify(name)}?: string;`);
  return ['export interface AcfFields {', ...lines, '}', ''].join('\n');
}
