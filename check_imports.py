import os, re, glob
os.chdir('d:/Antigravity')

js_files = glob.glob('src/**/*.js', recursive=True)
js_files.append('app.js')
js_files.append('firebase_sync.js')

has_error = False

for fpath in js_files:
    try:
        content = open(fpath, 'r', encoding='utf-8').read()
    except Exception:
        continue
    # Find all import { a, b, c } from 'path';
    imports = re.findall(r'import\s+\{([^}]+)\}\s+from\s+[\'\"`]\s*(.+?)\s*[\'\"`]', content)
    for names_str, imp_path in imports:
        if imp_path.startswith('http'): continue
        
        dir_name = os.path.dirname(fpath)
        target_path = os.path.normpath(os.path.join(dir_name, imp_path))
        
        if not os.path.exists(target_path):
            print(f'ERROR: Missing file {target_path} imported in {fpath}')
            has_error = True
            continue
            
        # check if names are exported
        target_content = open(target_path, 'r', encoding='utf-8').read()
        names = [n.strip() for n in names_str.split(',')]
        
        for name in names:
            if not name: continue
            if f'export {{' not in target_content and f'export default' not in target_content:
                pass
            
            # Simple check: does the string "name" appear inside an export block?
            # Or is it exported directly?
            if not re.search(r'export\s+.*?\b' + name + r'\b', target_content):
                # wait, what if it's exported in a multi-line export { ... }
                # we just check if it's in the file after 'export {'
                export_block_match = re.search(r'export\s+\{([^}]+)\}', target_content)
                found = False
                if export_block_match:
                    if name in [n.strip() for n in export_block_match.group(1).split(',')]:
                        found = True
                
                if not found:
                    print(f'ERROR: Missing export {name} in {target_path} (imported by {fpath})')
                    has_error = True

if not has_error:
    print('All imports and exports are perfectly valid!')
else:
    print('Check failed.')
