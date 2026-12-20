package org.json;
import com.google.gson.*;
public class JSONObject {
  final JsonObject data;
  public JSONObject(){data=new JsonObject();}
  public JSONObject(String text){data=JsonParser.parseString(text).getAsJsonObject();}
  JSONObject(JsonObject o){data=o;}
  public JSONObject put(String name,int v){data.addProperty(name,v);return this;}
  public JSONObject put(String name, boolean v){data.addProperty(name,v);return this;}
  public JSONObject put(String name,Object v){
    if(v instanceof JSONArray) data.add(name,((JSONArray)v).data);
    else if(v instanceof JSONObject) data.add(name,((JSONObject)v).data);
    else data.addProperty(name,(String)v);
    return this;
  }
  public int length(){return data.size();}
  public String getString(String name){return data.get(name).getAsString();}
  public boolean getBoolean(String name){return data.get(name).getAsBoolean();}
  public JSONArray getJSONArray(String name){return new JSONArray(data.getAsJsonArray(name));}
  public String toString(){return data.toString();}
}
