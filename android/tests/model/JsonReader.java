package android.util;
import java.io.*;
public final class JsonReader implements Closeable {
  private final com.google.gson.stream.JsonReader in;
  public JsonReader(Reader reader){in=new com.google.gson.stream.JsonReader(reader);in.setStrictness(com.google.gson.Strictness.STRICT);}
  public void beginArray() throws IOException {in.beginArray();}
  public void endArray() throws IOException {in.endArray();}
  public void beginObject() throws IOException {in.beginObject();}
  public void endObject() throws IOException {in.endObject();}
  public boolean hasNext() throws IOException {return in.hasNext();}
  public String nextName() throws IOException {return in.nextName();}
  public String nextString() throws IOException {return in.nextString();}
  public void skipValue() throws IOException {in.skipValue();}
  public JsonToken peek() throws IOException {return JsonToken.valueOf(in.peek().name());}
  public void close() throws IOException {in.close();}
}
