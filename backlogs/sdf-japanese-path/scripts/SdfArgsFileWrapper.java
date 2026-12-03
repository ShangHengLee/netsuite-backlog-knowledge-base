import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

/**
 * Calls the SuiteCloud SDK main() with arguments read from a UTF-8 file.
 *
 * Why: on Windows, non-ASCII characters (e.g. Japanese folder names) passed to
 * "file:import --paths" are turned into '?' before reaching the SDK.
 * Usage: pass the path of an args file (UTF-8, one argument per line,
 * empty lines ignored) as the first argument.
 *   java ... SdfArgsFileWrapper.java args.txt < /dev/null
 *
 * Keep this file ASCII-only. Put non-ASCII text in the args file instead.
 */
public class SdfArgsFileWrapper {
  public static void main(String[] a) throws Exception {
    List<String> lines = Files.readAllLines(Paths.get(a[0]), StandardCharsets.UTF_8);
    lines.removeIf(String::isEmpty);
    Class<?> c = Class.forName("com.netsuite.sdk.cli.SDF");
    c.getMethod("main", String[].class).invoke(null, (Object) lines.toArray(new String[0]));
  }
}
