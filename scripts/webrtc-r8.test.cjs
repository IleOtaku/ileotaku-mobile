const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Optional native regression: uses the real published AAR and R8, with no network
// access. Set WEBRTC_AAR and R8_JAR to local files and use a Java 17+ runtime.
test('WebRTC JNI release shrinking reproduces the missing bridge, accepts the narrow rule, and preserves startup', {
  skip: !process.env.WEBRTC_AAR || !process.env.R8_JAR,
  timeout: 60000,
}, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ileotaku-webrtc-r8-'));
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
  const properties = spawnSync(java, ['-XshowSettings:properties', '-version'], { encoding: 'utf8', timeout: 10000 });
  const javaHome = process.env.JAVA_HOME || /java\.home\s*=\s*([^\r\n]+)/.exec(properties.stderr || '')?.[1]?.trim();
  assert.ok(javaHome, 'Set JAVA_HOME to a Java 17+ runtime for the native regression');
  function run(args, cwd = directory) {
    const result = spawnSync(java, args, { cwd, encoding: 'utf8', timeout: 25000 });
    if (result.error) throw result.error;
    return { status: result.status, output: `${result.stdout || ''}\n${result.stderr || ''}` };
  }
  function success(args, cwd) {
    const result = run(args, cwd);
    assert.equal(result.status, 0, result.output);
    return result;
  }
  try {
    const aar = path.resolve(process.env.WEBRTC_AAR), r8 = path.resolve(process.env.R8_JAR);
    success(['-m', 'jdk.jartool/sun.tools.jar.Main', '--extract', '--file', aar, 'libs/shadow-all.jar']);
    success(['-m', 'jdk.jartool/sun.tools.jar.Main', '--extract', '--file', 'libs/shadow-all.jar', 'livekit/org/jni_zero/']);
    assert.equal(fs.existsSync(path.join(directory, 'livekit/org/jni_zero/JniZeroJni.class')), false);
    success(['-m', 'jdk.jartool/sun.tools.jar.Main', '--create', '--file', 'jni-zero.jar', 'livekit']);
    const root = path.resolve(__dirname, '..');
    const config = require('@expo/config').getConfig(root).exp;
    const plugin = config.plugins.find(value => Array.isArray(value) && value[0] === 'expo-build-properties');
    assert.ok(plugin, 'The rule must be supplied through the CNG config plugin');
    const rules = plugin[1].android.extraProguardRules;
    const consumerRules = fs.readFileSync(path.join(root, 'node_modules/@livekit/react-native-webrtc/android/consumer-rules.pro'), 'utf8');
    fs.writeFileSync(path.join(directory, 'before.pro'), `${consumerRules}\n-dontobfuscate\n`);
    fs.writeFileSync(path.join(directory, 'after.pro'), `${consumerRules}\n${rules}\n-dontobfuscate\n`);
    fs.mkdirSync(path.join(directory, 'before'));
    fs.mkdirSync(path.join(directory, 'after'));
    const command = ['-Xmx512m', '-cp', r8, 'com.android.tools.r8.R8', '--classfile', '--lib', javaHome];
    const before = run([...command, '--pg-conf', 'before.pro', '--output', 'before', 'jni-zero.jar']);
    assert.notEqual(before.status, 0, 'The uncorrected AAR must reproduce the release failure');
    assert.match(before.output, /Missing class livekit\.org\.jni_zero\.JniZeroJni/);
    success([...command, '--pg-conf', 'after.pro', '--output', 'after', 'jni-zero.jar']);
    fs.writeFileSync(path.join(directory, 'JniStartupCheck.java'), `
      import java.util.*;
      public class JniStartupCheck {
        public static void main(String[] args) throws Exception {
          Class<?> type = Class.forName("livekit.org.jni_zero.JniZero");
          var init = type.getDeclaredMethod("init");
          init.setAccessible(true);
          Object[] result = (Object[]) init.invoke(null);
          if (result.length != 3 || result[2] != type.getClassLoader()
              || !((List<?>) result[0]).isEmpty() || !((Map<?, ?>) result[1]).isEmpty())
            throw new AssertionError("JNI default class-loader startup was changed");
          System.out.println("JNI startup preserved after R8");
        }
      }
    `);
    success(['-m', 'jdk.compiler/com.sun.tools.javac.Main', 'JniStartupCheck.java']);
    const startup = success(['-cp', ['after', '.'].join(path.delimiter), 'JniStartupCheck']);
    assert.match(startup.output, /JNI startup preserved after R8/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
