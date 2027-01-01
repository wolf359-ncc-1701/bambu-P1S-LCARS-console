#include <jni.h>
#include <stdlib.h>
#include "_cgo_export.h"

JNIEXPORT jboolean JNICALL
Java_com_wolf359_lcarsteam_Link_start(JNIEnv *env, jclass cls, jstring path, jstring cfg) {
    if (!path || !cfg) return JNI_FALSE;
    const char *dir = (*env)->GetStringUTFChars(env, path, NULL);
    if (!dir) return JNI_FALSE;
    const char *text = (*env)->GetStringUTFChars(env, cfg, NULL);
    int started = 0;
    if (text) {
        started = LCARSStart((char*)dir, (char*)text);
        (*env)->ReleaseStringUTFChars(env, cfg, text);
    }
    (*env)->ReleaseStringUTFChars(env, path, dir);
    return started ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL
Java_com_wolf359_lcarsteam_Link_network(JNIEnv *env, jclass cls, jstring state) {
    const char *s = (*env)->GetStringUTFChars(env, state, NULL);
    if (s) {
        LCARSNetwork((char*)s);
        (*env)->ReleaseStringUTFChars(env, state, s);
    }
}

JNIEXPORT jbyteArray JNICALL
Java_com_wolf359_lcarsteam_Link_query(JNIEnv *env, jclass cls, jstring req) {
    if (!req || (*env)->GetStringUTFLength(env,req)>768) return NULL;
    const char *s = (*env)->GetStringUTFChars(env, req, NULL);
    if (!s) return NULL;
    int n = 0;
    void *response = LCARSQuery((char*)s,&n);
    (*env)->ReleaseStringUTFChars(env, req, s);
    if (!response) return NULL;
    jbyteArray out = (*env)->NewByteArray(env,n);
    if (out) (*env)->SetByteArrayRegion(env,out,0,n,(const jbyte*)response);
    free(response);
    return out;
}
