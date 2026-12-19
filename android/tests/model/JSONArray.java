package org.json;
import com.google.gson.*;
public class JSONArray {
  final JsonArray data;
  public JSONArray(){data=new JsonArray();}
  JSONArray(JsonArray a){data=a;}
  public JSONArray put(Object o){data.add(((JSONObject)o).data);return this;}
  public int length(){return data.size();}
  public JSONObject getJSONObject(int i){return new JSONObject(data.get(i).getAsJsonObject());}
}
