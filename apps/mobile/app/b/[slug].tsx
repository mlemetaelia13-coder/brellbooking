import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, ArrowUpRight, MapPin, ShieldCheck, Star } from "lucide-react-native";
import { useAppTheme } from "../../../src/theme/theme-provider";
import { getMobileTheme } from "@brellbook/tokens/mobile";

const API_BASE = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");
const WEB_BASE = process.env.EXPO_PUBLIC_WEB_APP_URL || "https://brellbooking-web-git-preview-mlemetaelia13-8534.vercel.app";
type PublicBusiness = { name:string; profile:{description?:string|null;isVerified:boolean;category?:string|null;logoUrl?:string|null;coverImageUrl?:string|null};locations:{id:string;name:string;city?:string|null}[];services:{id:string;name:string;durationMinutes:number;price:string;currency:string;usdPrice?:string|null}[];rating:{average:number|null;count:number} };

export default function PublicBusinessMobileScreen() {
  const { slug } = useLocalSearchParams<{slug:string}>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [data,setData] = useState<PublicBusiness|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  useEffect(()=>{let active=true; fetch(API_BASE+"/api/public/businesses/"+encodeURIComponent(String(slug))).then(async response=>{if(!response.ok) throw new Error("This business page is unavailable.");return response.json() as Promise<PublicBusiness>;}).then(value=>{if(active)setData(value);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"Unable to load the business.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[slug]);
  const openBooking = async (serviceId?:string) => {
    const suffix = serviceId ? "?serviceItemId="+encodeURIComponent(serviceId) : "";
    await Linking.openURL(WEB_BASE+"/"+encodeURIComponent(String(slug))+suffix+"#book");
  };
  return <SafeAreaView style={[styles.screen,{backgroundColor:colors.canvas}]}>
    <View style={styles.header}><Pressable onPress={()=>router.back()} style={styles.back}><ArrowLeft size={18} color={colors.textPrimary}/></Pressable><Text style={[styles.headerTitle,{color:colors.textPrimary}]}>BrellBook</Text><View style={{flex:1}}/></View>
    {loading?<View style={styles.center}><ActivityIndicator color={colors.primary}/><Text style={{color:colors.textSecondary,marginTop:10}}>Loading business…</Text></View>:error?<View style={styles.center}><Text style={{color:colors.textPrimary}}>{error}</Text></View>:data?<ScrollView contentContainerStyle={styles.content}>
      {data.profile.coverImageUrl?<Image source={{uri:data.profile.coverImageUrl}} style={styles.cover}/>:<View style={[styles.cover,{backgroundColor:colors.surfaceSecondary}]}/>}
      <View style={[styles.identity,{backgroundColor:colors.glassSurface,borderColor:colors.glassBorder}]}>
        <View style={styles.nameRow}><Text style={[styles.name,{color:colors.textPrimary}]}>{data.name}</Text>{data.profile.isVerified?<ShieldCheck size={17} color={colors.primary}/>:null}</View>
        <Text style={[styles.subtitle,{color:colors.textSecondary}]}>{data.profile.category||"Local business"} · {data.rating.average?data.rating.average.toFixed(1)+" stars":"New listing"}</Text>
        <Text style={[styles.description,{color:colors.textSecondary}]}>{data.profile.description||"Explore services and book a time that works for you."}</Text>
        {data.locations.map(item=><View key={item.id} style={styles.location}><MapPin size={15} color={colors.primary}/><Text style={{color:colors.textSecondary,fontSize:12}}>{item.name} · {item.city||"Tanzania"}</Text></View>)}
      </View>
      <Text style={[styles.section,{color:colors.textPrimary}]}>Services</Text>
      {data.services.map(item=><View key={item.id} style={[styles.service,{backgroundColor:colors.surface,borderColor:colors.border}]}><View style={{flex:1}}><Text style={[styles.serviceName,{color:colors.textPrimary}]}>{item.name}</Text><Text style={[styles.meta,{color:colors.textSecondary}]}>{item.durationMinutes} min · {item.currency} {Number(item.price).toLocaleString()} {item.usdPrice?"· $"+Number(item.usdPrice).toLocaleString():""}</Text></View><Pressable onPress={()=>void openBooking(item.id)} style={styles.book}><Text style={styles.bookText}>Book</Text><ArrowUpRight size={14} color="#FFFFFF"/></Pressable></View>)}
      <Pressable onPress={()=>void openBooking()} style={styles.primary}><Text style={styles.bookText}>Continue to booking</Text><ArrowUpRight size={16} color="#FFFFFF"/></Pressable>
    </ScrollView>:null}
  </SafeAreaView>;
}
const styles=StyleSheet.create({screen:{flex:1},header:{height:54,paddingHorizontal:16,flexDirection:"row",alignItems:"center",gap:11},back:{width:34,height:34,borderRadius:12,borderWidth:1,borderColor:"#64748B55",alignItems:"center",justifyContent:"center"},headerTitle:{fontSize:15,fontWeight:"800"},center:{flex:1,alignItems:"center",justifyContent:"center",padding:24},content:{padding:16,paddingBottom:35},cover:{height:165,width:"100%",borderRadius:20,resizeMode:"cover"},identity:{marginTop:12,padding:16,borderWidth:1,borderRadius:20},nameRow:{flexDirection:"row",alignItems:"center",gap:7},name:{fontSize:21,fontWeight:"800"},subtitle:{fontSize:11,marginTop:6},description:{fontSize:12,lineHeight:18,marginTop:12},location:{flexDirection:"row",alignItems:"center",gap:7,marginTop:10},section:{fontSize:18,fontWeight:"800",marginTop:24,marginBottom:10},service:{borderWidth:1,borderRadius:16,padding:13,marginBottom:9,flexDirection:"row",alignItems:"center",gap:12},serviceName:{fontSize:12,fontWeight:"800"},meta:{fontSize:10,marginTop:5},book:{backgroundColor:"#0D9488",paddingHorizontal:12,minHeight:35,borderRadius:10,flexDirection:"row",alignItems:"center",gap:5},bookText:{fontSize:11,fontWeight:"800",color:"#FFFFFF"},primary:{marginTop:12,minHeight:47,backgroundColor:"#0D9488",borderRadius:12,alignItems:"center",justifyContent:"center",flexDirection:"row",gap:7}});
