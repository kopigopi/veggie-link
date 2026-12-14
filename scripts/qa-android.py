#!/usr/bin/env python3
"""Exercise the signed release APK through Android's accessibility tree and ADB."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET

parser = argparse.ArgumentParser()
parser.add_argument('--adb', required=True)
version = json.loads(Path('src-tauri/tauri.conf.json').read_text())['version']
parser.add_argument('--apk', default=f'artifacts/veggie-link-{version}-android.apk')
parser.add_argument('--serial', default='emulator-5554')
parser.add_argument('--screenshots', default='artifacts/screenshots')
parser.add_argument('--layout-matrix', action='store_true', help='Check multiple emulator sizes with real swipe gestures')
parser.add_argument('--layout-only', action='store_true', help='Check layouts using the already installed release APK')
parser.add_argument('--landscape-only', action='store_true', help='Limit the layout matrix to rotated phones and tablets')
args = parser.parse_args()
if args.layout_only or args.landscape_only:
    args.layout_matrix = True
directory = Path(args.screenshots)
directory.mkdir(parents=True, exist_ok=True)
package = 'com.veggielink.game'
checks = []

def adb(*command):
    result = subprocess.run([args.adb, '-s', args.serial, *command], check=True,
                            capture_output=True, timeout=45)
    return result.stdout

def ui(predicate=None):
    # WebView's accessibility tree appears after the initial native activity has launched.
    values = []
    for _ in range(15):
        try:
            # A failed dump can leave the previous activity's XML on disk.
            adb('shell', 'rm', '-f', '/sdcard/veggie-qa.xml')
            adb('shell', 'uiautomator', 'dump', '/sdcard/veggie-qa.xml')
            tree = ET.fromstring(adb('exec-out', 'cat', '/sdcard/veggie-qa.xml'))
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, ET.ParseError):
            time.sleep(1)
            continue
        values = [n.get('text') or n.get('content-desc') for n in tree.iter('node')]
        if 'Veggie Link' in values and len([v for v in values if v]) > 3 and (predicate is None or predicate(tree)):
            return tree
        time.sleep(1)
    raise AssertionError(f'Expected game accessibility state did not load: {values}')

def label(node):
    return node.get('text') or node.get('content-desc') or ''

def labels(tree):
    return [label(node) for node in tree.iter('node')]

def tap_node(node):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '')))
    adb('shell', 'input', 'tap', str((x1+x2)//2), str((y1+y2)//2))

def tap(name, tree=None, prefix=False):
    matches = lambda n: n.get('clickable') == 'true' and (label(n).startswith(name) if prefix else label(n) == name)
    tree = tree if tree is not None else ui(lambda t: any(matches(n) for n in t.iter('node')))
    nodes = [n for n in tree.iter('node') if n.get('clickable') == 'true'
             and (label(n).startswith(name) if prefix else label(n) == name)]
    assert nodes, f'Button missing: {name}; {labels(tree)}'
    tap_node(nodes[0])

def tiles(tree):
    return [n for n in tree.iter('node') if re.fullmatch(r'R\d+C\d+ .+', label(n))]

def full_board(tree):
    cells = tiles(tree)
    if not cells:
        return False
    positions = [tuple(map(int, re.findall(r'\d+', label(n))[:2])) for n in cells]
    return len(cells) == max(p[0] for p in positions) * max(p[1] for p in positions)

def screenshot(name):
    path = directory / f'android-installed-{name}.png'
    path.write_bytes(adb('exec-out', 'screencap', '-p'))
    return path

def passed(name):
    checks.append(name)
    print(f'PASS {name}', flush=True)

def bounds(node):
    return tuple(map(int, re.findall(r'\d+', node.get('bounds', ''))))

def assert_screen(tree, names, tile_count=None):
    webview = next(n for n in tree.iter('node') if n.get('class') == 'android.webkit.WebView')
    left, top, right, bottom = bounds(webview)
    values = labels(tree)
    for name in names:
        assert name in values, f'Visible control missing: {name}; {values}'
    if tile_count is not None:
        assert len(tiles(tree)) == tile_count, f'Only {len(tiles(tree))}/{tile_count} tiles visible'
    for node in webview.iter('node'):
        if label(node) or node.get('clickable') == 'true':
            x1, y1, x2, y2 = bounds(node)
            # WebView accessibility converts CSS coordinates to physical pixels;
            # fractional display densities can round the document boundary by 1px.
            assert left-2 <= x1 < x2 <= right+2 and top-2 <= y1 < y2 <= bottom+2, f'Clipped node: {label(node)}, {bounds(node)}, viewport {bounds(webview)}'
    return webview

def assert_swipes_do_not_scroll(tree, name):
    webview = next(n for n in tree.iter('node') if n.get('class') == 'android.webkit.WebView')
    left, top, right, bottom = bounds(webview)
    time.sleep(1)
    before = screenshot(f'{name}-before-swipe')
    # Swipe in the content margin, outside the tile buttons and system gesture area.
    x = right - max(18, (right-left)//40)
    for start, end in [(bottom-100, top+100), (top+100, bottom-100)]:
        adb('shell', 'input', 'swipe', str(x), str(start), str(x), str(end), '400')
        time.sleep(.3)
        after = screenshot(f'{name}-after-swipe')
        compare_timer_region(before, after, webview.get('bounds'))
    passed(f'{name}-all-controls-visible-no-swipe-scroll')

def rotate(rotation):
    adb('shell', 'wm', 'user-rotation', 'lock', rotation)
    # UIAutomator restores its initial rotation on disconnect. Wait for the
    # display to rotate before connecting, so it cannot restore a stale angle.
    for _ in range(20):
        display = adb('shell', 'dumpsys', 'window', 'displays').decode(errors='replace')
        if re.search(rf'^\s+mRotation={rotation} mDeferredRotationPauseCount=', display, re.MULTILINE):
            return
        time.sleep(.2)
    raise AssertionError(f'Display did not reach rotation {rotation}')

def layout_matrix():
    landscape_counts = []
    for name, size, density, rotation in [('short-16-9', '720x1280', '320', '0'),
                                          ('long-20-9', '1080x2400', '440', '0'),
                                          ('long-22-9', '1080x2640', '480', '0'),
                                          ('tablet-3-4', '1200x1600', '240', '0'),
                                          ('landscape-16-9', '720x1280', '320', '1'),
                                          ('landscape-20-9', '1080x2400', '440', '1'),
                                          ('landscape-tablet', '1200x1600', '240', '1')]:
        if args.landscape_only and rotation == '0':
            continue
        adb('shell', 'am', 'force-stop', package)
        adb('shell', 'wm', 'size', size)
        adb('shell', 'wm', 'density', density)
        adb('shell', 'pm', 'clear', package)
        launch()
        rotate(rotation)
        tree = ui(lambda t: t.get('rotation') == rotation and 'Rules' in labels(t))
        assert_screen(tree, ['Rules', 'Mute sound', 'Best'])
        tap('Casual', tree, prefix=True)
        tree = ui(lambda t: t.get('rotation') == rotation and full_board(t))
        count = len(tiles(tree))
        assert count % 2 == 0
        assert_screen(tree, ['Hint', 'Shuffle', 'Mute sound'], count)
        if rotation == '0':
            assert count == 72, 'Portrait board must contain 36 pairs'
        if rotation == '1':
            landscape_counts.append(count)
            first = next(n for n in tiles(tree) if label(n).startswith('R1C1 '))
            second = next(n for n in tiles(tree) if label(n).startswith('R2C1 '))
            assert abs(bounds(second)[0] - bounds(first)[0]) <= 2 and bounds(second)[1] > bounds(first)[1], 'Landscape board must use its generated wide layout'
            rotate('0')
            portrait = ui(lambda t: t.get('rotation') == '0' and len(tiles(t)) == count)
            assert sorted(label(n) for n in tiles(portrait)) == sorted(label(n) for n in tiles(tree)), 'Rotation changed board progress'
            assert_screen(portrait, ['Hint', 'Shuffle', 'Mute sound'], count)
            rotate('1')
            tree = ui(lambda t: t.get('rotation') == '1' and len(tiles(t)) == count)
            passed(f'{name}-rotation-preserves-board')
        assert_swipes_do_not_scroll(tree, f'{name}-casual')
        tap('Home', tree)
        tree = ui(lambda t: 'Continue' in labels(t) and 'Rules' in labels(t))
        assert_screen(tree, ['Continue', 'Rules', 'Mute sound', 'Best'])
        assert_swipes_do_not_scroll(tree, f'{name}-saved-home')
        tap('Rules', tree)
        tree = ui(lambda t: 'Got it' in labels(t))
        assert_screen(tree, ['Got it', 'How to play'])
        tap('Got it', tree)
        tap('Timed', prefix=True)
        tap('Start new game')
        tree = ui(lambda t: len(tiles(t)) == count and 'Level 1' in labels(t))
        assert len({label(n).split(' ', 1)[1] for n in tiles(tree)}) == 12
        assert_screen(tree, ['Hint', 'Shuffle', 'Mute sound'], count)
        screenshot(f'{name}-timed')
        passed(f'{name}-rules-and-timed-controls-visible')
        passed(f'{name}-fixed-stage-density-{count // 2}-pairs')
    assert len(set(landscape_counts)) > 1, 'Landscape density did not adapt to display size'

def launch():
    adb('shell', 'am', 'start', '-n', f'{package}/.MainActivity')

def timer(tree):
    return next(re.search(r'\d+:\d{2}', value).group(0) for value in labels(tree) if value.startswith('Time left ') and re.search(r'\d+:\d{2}', value))

def compare_timer_region(first, second, bounds):
    # A modal hides the HUD from accessibility. Compare the visible timer pixels instead.
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', bounds))
    region = {'left': x1, 'top': y1, 'width': x2-x1, 'height': y2-y1}
    code = "import sharp from 'sharp'; const r=JSON.parse(process.argv[3]); const a=await sharp(process.argv[1]).extract(r).raw().toBuffer(); const b=await sharp(process.argv[2]).extract(r).raw().toBuffer(); if(!a.equals(b)) throw Error('Paused timer pixels changed');"
    subprocess.run(['node', '--input-type=module', '-e', code, str(first), str(second), json.dumps(region)], check=True)

original_accessibility = adb('shell', 'settings', 'get', 'secure', 'accessibility_enabled').decode().strip()
original_haptics = adb('shell', 'settings', 'get', 'system', 'haptic_feedback_enabled').decode().strip()
original_auto_rotation = adb('shell', 'settings', 'get', 'system', 'accelerometer_rotation').decode().strip()
original_rotation = adb('shell', 'settings', 'get', 'system', 'user_rotation').decode().strip()
try:
    if not args.layout_only:
        adb('install', '-r', args.apk)
    installed = adb('shell', 'dumpsys', 'package', package).decode()
    assert f'versionName={version}' in installed, 'Installed APK version differs from the source'
    expected_code = json.loads(Path('src-tauri/tauri.conf.json').read_text())['bundle']['android']['versionCode']
    assert int(re.search(r'versionCode=(\d+)', installed).group(1)) == expected_code, 'Installed APK build code differs from the source'
    if args.layout_only:
        adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1')
        layout_matrix()
        print(json.dumps({'platform': 'Android 16 installed signed release APK', 'checks': checks}, ensure_ascii=False), flush=True)
        raise SystemExit(0)
    adb('shell', 'pm', 'clear', package)  # This dedicated emulator contains only QA progress.
    adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1')
    adb('shell', 'settings', 'put', 'system', 'haptic_feedback_enabled', '1')
    launch()
    tree = ui(lambda t: 'Rules' in labels(t) and any(value.startswith('Casual') for value in labels(t)))
    assert 'Veggie Link' in labels(tree)
    assert tree.get('rotation') == '0'
    screenshot('home')
    passed('release-install-home-portrait')
    tap('Rules', tree)
    tree = ui(lambda t: any('Paths can turn twice' in value for value in labels(t)))
    tap('Got it', tree)
    tap('Casual', prefix=True)
    tree = ui(lambda t: len(tiles(t)) == 72)
    assert len(tiles(tree)) == 72
    assert len({label(n).split(' ', 1)[1] for n in tiles(tree)}) == 12
    screenshot('full-board')
    tap('Hint', tree)
    screenshot('hint')
    tree = ui(lambda t: len(tiles(t)) == 72)
    # Any adjacent equal pair is a legal match, independent of the app's hint algorithm.
    cells = [(tuple(map(int, re.findall(r'\d+', label(n))[:2])), label(n).split(' ', 1)[1], n) for n in tiles(tree)]
    pair = next((a[2], b[2]) for i, a in enumerate(cells) for b in cells[i+1:]
                if a[1] == b[1] and abs(a[0][0]-b[0][0])+abs(a[0][1]-b[0][1]) == 1)
    for node in pair:
        tap_node(node)
    tree = ui(lambda t: len(tiles(t)) == 70 and '100' in labels(t))
    assert len(tiles(tree)) == 70 and '100' in labels(tree)
    vibrations = adb('shell', 'dumpsys', 'vibrator_manager').decode(errors='replace')
    (directory / 'android-vibration.txt').write_text(vibrations)
    recent = vibrations.split('Recent vibrations:', 1)[1].split('Aggregated vibration history:', 1)[0]
    app_records = [line for line in recent.splitlines() if f'| {package} (uid=' in line]
    assert app_records, 'Successful pair did not reach Android vibration service'
    assert 'performHapticFeedback(constant=16)' in app_records[-1], 'Pair did not use system CONFIRM feedback'
    assert 'Step=50ms' not in app_records[-1], 'Unexpected fixed-duration waveform'
    passed('successful-match-native-system-confirm-feedback')
    tap('Shuffle', tree)
    tree = ui(lambda t: len(tiles(t)) == 70)
    assert len(tiles(tree)) == 70
    time.sleep(3)
    screenshot('game')
    passed('matching-hint-shuffle')
    adb('shell', 'input', 'keyevent', '4')
    tree = ui(lambda t: 'Paused' in labels(t))
    assert 'Paused' in labels(tree)
    screenshot('pause')
    tap('Continue', tree)
    adb('shell', 'input', 'keyevent', '3')
    time.sleep(3)
    launch()
    tree = ui(lambda t: 'Paused' in labels(t))
    assert 'Paused' in labels(tree)
    tap('Continue', tree)
    adb('shell', 'am', 'force-stop', package)
    launch()
    tap('Continue')
    tree = ui(lambda t: len(tiles(t)) == 70 and '100' in labels(t))
    assert len(tiles(tree)) == 70 and '100' in labels(tree)
    passed('system-back-background-pause-process-restart-save')
    tap('Home', tree)
    tap('Timed', prefix=True)
    tree = ui(lambda t: 'New game?' in labels(t))
    assert 'New game?' in labels(tree)
    tap('Start new game', tree)
    tree = ui(lambda t: len(tiles(t)) == 72 and 'Level 1' in labels(t))
    assert len(tiles(tree)) == 72 and 'Level 1' in labels(tree)
    assert len({label(n).split(' ', 1)[1] for n in tiles(tree)}) == 12
    timer_bounds = next(n.get('bounds') for n in tree.iter('node') if label(n).startswith('Time left '))
    adb('shell', 'input', 'keyevent', '4')
    tree = ui(lambda t: 'Paused' in labels(t))
    assert 'Paused' in labels(tree)
    baseline = screenshot('timer-paused-before')
    adb('shell', 'input', 'keyevent', '3')
    time.sleep(5)
    launch()
    tree = ui(lambda t: 'Paused' in labels(t))
    assert 'Paused' in labels(tree)
    compare_timer_region(baseline, screenshot('timer-paused-after'), timer_bounds)
    tap('Continue', tree)
    tree = ui(lambda t: 'Paused' not in labels(t) and len(tiles(t)) == 72)
    first_time = timer(tree)
    time.sleep(2)
    assert timer(ui()) != first_time
    screenshot('timed')
    passed('timed-native-pause-freezes-clock')
    # A disabled system touch-feedback setting must suppress successful-match
    # feedback, while matching and scoring continue normally.
    def match_feedback_records(filename):
        report = adb('shell', 'dumpsys', 'vibrator_manager').decode(errors='replace')
        (directory / filename).write_text(report)
        recent = report.split('Recent vibrations:', 1)[1].split('Aggregated vibration history:', 1)[0]
        return [line for line in recent.splitlines()
                if package in line and 'performHapticFeedback(constant=16)' in line]
    before_muted = match_feedback_records('android-vibration-before-disabled.txt')
    adb('shell', 'settings', 'put', 'system', 'haptic_feedback_enabled', '0')
    time.sleep(.5)
    cells = [(tuple(map(int, re.findall(r'\d+', label(n))[:2])), label(n).split(' ', 1)[1], n) for n in tiles(tree)]
    pair = next((a[2], b[2]) for i, a in enumerate(cells) for b in cells[i+1:]
                if a[1] == b[1] and abs(a[0][0]-b[0][0])+abs(a[0][1]-b[0][1]) == 1)
    for node in pair:
        tap_node(node)
    tree = ui(lambda t: len(tiles(t)) == 70 and '100' in labels(t))
    after_muted = match_feedback_records('android-vibration-disabled.txt')
    # Suppressed requests still have service bookkeeping duration. Require the
    # rejection status and absent motor start, rather than exactly 0ms elapsed.
    new_records = [line for line in after_muted if line not in before_muted]
    assert new_records and all('ignored_for_settings' in line and re.search(r'start:\s*\|', line)
                               for line in new_records), 'Feedback ignored the disabled system touch-feedback setting'
    passed('system-touch-feedback-disabled-matching-continues')
    adb('shell', 'settings', 'put', 'system', 'haptic_feedback_enabled', '1')
    if args.layout_matrix:
        layout_matrix()
    errors = adb('logcat', '-d', '-t', '200', 'AndroidRuntime:E', 'chromium:E', '*:S').decode(errors='replace')
    assert 'FATAL EXCEPTION' not in errors, errors
    print(json.dumps({'platform': 'Android 16 installed signed release APK',
                      'sdk': adb('shell', 'getprop', 'ro.build.version.sdk').decode().strip(),
                      'checks': checks}, ensure_ascii=False), flush=True)
finally:
    if args.layout_matrix:
        adb('shell', 'wm', 'size', 'reset')
        adb('shell', 'wm', 'density', 'reset')
        adb('shell', 'wm', 'user-rotation', 'lock', original_rotation if original_rotation != 'null' else '0')
        if original_auto_rotation != '0':
            adb('shell', 'wm', 'user-rotation', 'free')
        for setting, value in [('accelerometer_rotation', original_auto_rotation), ('user_rotation', original_rotation)]:
            if value == 'null':
                adb('shell', 'settings', 'delete', 'system', setting)
            else:
                adb('shell', 'settings', 'put', 'system', setting, value)
    adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', original_accessibility)
    if original_haptics == 'null':
        adb('shell', 'settings', 'delete', 'system', 'haptic_feedback_enabled')
    else:
        adb('shell', 'settings', 'put', 'system', 'haptic_feedback_enabled', original_haptics)
