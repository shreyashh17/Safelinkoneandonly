import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {theme} from '../theme';
export default function WebBackdrop(){return <LinearGradient pointerEvents="none" colors={theme.gradient.background} locations={[0,.62,1]} style={StyleSheet.absoluteFillObject}/>;}
