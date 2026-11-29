const { merge } = require('webpack-merge')
const commonConfiguration = require('./webpack.common.js')
const { CleanWebpackPlugin } = require('clean-webpack-plugin')

module.exports = merge(
    commonConfiguration(true),
    {
        mode: 'production',
        devtool: false,
        output: { filename: '[name].[contenthash].js', chunkFilename: '[name].[contenthash].js' },
        optimization:
        {
            runtimeChunk: 'single',
            splitChunks:
            {
                cacheGroups:
                {
                    three:
                    {
                        test: /[\\/]node_modules[\\/]three[\\/]build[\\/]/,
                        name: 'vendor-three', chunks: 'all', priority: 20, enforce: true
                    }
                }
            }
        },
        plugins:
        [
            new CleanWebpackPlugin()
        ]
    }
)
