package android.system;
import java.nio.file.*;
public final class Os {
  public static void rename(String from, String to) throws java.io.IOException {
    Files.move(Paths.get(from),Paths.get(to),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
  }
}
