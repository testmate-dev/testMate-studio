// Licensed to the Software Freedom Conservancy (SFC) under one
// or more contributor license agreements.  See the NOTICE file
// distributed with this work for additional information
// regarding copyright ownership.  The SFC licenses this file
// to you under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License.  You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.
//
// Derived from Selenium IDE (https://github.com/SeleniumHQ/selenium-ide),
// packages/side-recorder/webpack.config.babel.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

const path = require('path')
const { DefinePlugin } = require('webpack')
//const ExtractTextPlugin = require('extract-text-webpack-plugin')
const CopyWebpackPlugin = require('copy-webpack-plugin')
const { VueLoaderPlugin } = require('vue-loader')

const isProduction = process.env.NODE_ENV === 'production'

module.exports = {
  context: path.resolve(__dirname, 'src'),
  devtool: isProduction ? 'source-map' : 'cheap-module-source-map',
  mode: isProduction ? 'production' : 'development',
  entry: {
    background: ['./background'],
    record: ['./content'],
    ui: ['./ui/main.ts'],
    // Runs in the page itself, injected by content/prompt-injector.ts
    prompt: ['./content/prompt.ts'],
  },
  output: {
    path: path.resolve(__dirname, 'build/assets'),
    filename: '[name].js',
    publicPath: '/assets/',
    libraryTarget: 'umd',
  },
  resolve: {
    extensions: ['.ts', '.js', '.json', '.vue'],
    alias: {
      vue$: 'vue/dist/vue.runtime.esm-bundler.js',
    },
  },
  module: {
    rules: [
      {
        test: /\.vue$/,
        loader: 'vue-loader',
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
      // Process JS and TypeScript with Babel. This rule stays at the top
      // level: vue-loader copies only top-level rules to the render
      // functions it compiles from templates, which hold TypeScript too.
      {
        test: /\.(js|ts)$/,
        include: [path.resolve(__dirname, 'src')],
        use: [
          {
            loader: 'babel-loader',
            options: {
              compact: true,
            },
          },
        ],
      },
      {
        // "oneOf" will traverse all following loaders until one will
        // match the requirements. When no loader matches it will fall
        // back to the "file" loader at the end of the loader list.
        oneOf: [
          {
            test: /\.(png|jpe?g|gif|svg|ico|webp|woff2?|eot|ttf|otf)$/i,
            type: 'asset/resource',
            generator: {
              filename: 'media/[name].[hash:8][ext]',
            },
          },
          // ** STOP ** Are you adding a new loader?
          // Make sure to add the new loader(s) before the "file" loader.
        ],
      },
    ],
  },
  plugins: [].concat([
    new VueLoaderPlugin(),
    // Vue esm-bundler compile-time feature flags
    new DefinePlugin({
      __VUE_OPTIONS_API__: JSON.stringify(true),
      __VUE_PROD_DEVTOOLS__: JSON.stringify(false),
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: JSON.stringify(false),
    }),
    // Copy non-umd assets to vendor
    new CopyWebpackPlugin({
      patterns: [
        { from: 'background/config.js', to: './' },
        { from: 'content/highlight.css', to: './' },
        { from: 'ui/ui.html', to: '../ui.html' },
        { from: 'manifest.json', to: '../' },
        { from: 'icons', to: '../icons' },
      ],
    }),
    // Note: this won't work without ExtractTextPlugin.extract(..) in `loaders`.
    /*new ExtractTextPlugin({
      filename: 'css/[name].[hash:8].css',
    }),*/
  ]),
}
