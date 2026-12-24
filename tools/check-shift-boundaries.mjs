import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = path.resolve('src');
const config = ts.getParsedCommandLineOfConfigFile(path.resolve('tsconfig.json'), {}, ts.sys);
const relative = file => path.relative(root, file).split(path.sep).join('/');
const model = 'entities/shift/model/';
const layers = ['shared/', 'entities/shift/', 'features/shift-controls/', 'pages/shift/'];
const layer = file => layers.findIndex(prefix => file.startsWith(prefix));

function violation(from, to, typeOnly) {
  const source = layer(from), target = layer(to);
  if (source >= 0 && target > source) return 'Cannot import a higher layer';
  if (source === 0 && /^(entities|features|pages|app|widgets)\//.test(to)) return 'Shared cannot depend on application layers';
  if (source !== target && (target === 1 || target === 2) && to !== layers[target] + 'index.ts')
    return 'Use the public index.ts of ' + layers[target];
  if (source > 0 && target < 0 && /^(entities|features|pages|app|widgets)\//.test(to))
    return 'Shift cannot depend on another slice';
  if (to.startsWith(model + 'systems/') && from !== model + 'game.ts') {
    const base = to === model + 'systems/mission-system.ts' && from.startsWith(model + 'systems/');
    if (!base) return 'Only game.ts may wire concrete systems';
  }
  if (!from.startsWith(model)) return;
  if (!to.startsWith(model)) return 'Keep the simulation independent of UI and external packages';
  const dependency = to.slice(model.length);
  const owner = from.slice(model.length);
  if (owner.startsWith('ports/') && !typeOnly) return 'Ports may only import or export types';
  if (dependency === 'game.ts') return 'Game is the composition root';
  if (dependency.startsWith('session/') && owner !== 'game.ts' && !owner.startsWith('session/'))
    return 'Session orchestration is private to the composition root';
  if (dependency === 'forecast.ts') return 'Forecast is an entry point';
}

function specifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
  if (ts.isExternalModuleReference(node)) return node.expression;
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) return node.arguments[0];
}

export function checkSource(file, code) {
  const from = relative(file);
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const errors = [];
  function report(node, reason) {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
    errors.push('src/' + from + ':' + (line + 1) + ':' + (character + 1) + ' ' + reason + ' (' + node.getText(source) + ')');
  }

  const restrictWrites = from.startsWith(model + 'systems/') ||
    from.startsWith(model + 'session/') || from === model + 'forecast.ts';

  function visit(node) {
    if (from.startsWith(model + 'ports/') && ts.isInterfaceDeclaration(node)) {
      for (const member of node.members) {
        if (node.name.text.endsWith('View') && ts.isPropertySignature(member) &&
            !member.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ReadonlyKeyword))
          report(member, 'View properties must be readonly');
        if (node.name.text.endsWith('Commands') && !ts.isMethodSignature(member))
          report(member, 'Commands must expose methods only');
      }
    }
    // Object.assign accepts readonly targets even in strict TypeScript.
    if (restrictWrites && ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'assign' &&
        ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'Object' &&
        node.arguments.length && !ts.isObjectLiteralExpression(node.arguments[0]) &&
        node.arguments[0].kind !== ts.SyntaxKind.ThisKeyword)
      report(node.expression, 'Use owner commands instead of Object.assign');

    const spec = specifier(node);
    if (spec) {
      let reason;
      if (ts.isStringLiteralLike(spec)) {
        const name = spec.text.split(/[?#]/)[0].replace(/^\/src\//, root + '/');
        const resolved = ts.resolveModuleName(name, file, config.options, ts.sys).resolvedModule;
        const to = resolved ? relative(resolved.resolvedFileName)
          : name.startsWith('.') ? relative(path.resolve(path.dirname(file), name)) : name;
        reason = violation(from, to, node.isTypeOnly || node.importClause?.isTypeOnly || ts.isImportTypeNode(node));
      } else if (from.startsWith(model)) {
        reason = 'Model imports must use a string literal';
      }
      if (reason) report(spec, reason);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = config.fileNames.flatMap(file => checkSource(file, ts.sys.readFile(file)));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log('Shift module boundaries OK');
}
